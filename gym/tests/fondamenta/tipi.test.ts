// Punti delicati di types.ts (contratto §2): li controlla tsc -b (progetto test); a runtime i test passano sempre.
import { describe, expectTypeOf, it } from 'vitest';
import type {
  AllenamentoPerTimer, Archivio, AzioniSerie, BersaglioCassetto, CampoPubblico, Catalogo, CatalogoMinimo, Contesto, DatoRT,
  EffettoSpunta, EsCarico, EsercizioDef, EsitoPrepara, EventoArchivio, InfoCella, InfoProg, OpzioniAvvioTimer, RigaSerie,
  SchedaDef, SchedaMinima, SedutaPubblica, Servizi, Sessione, Settimane, StatoTimer, TargetSerie, TipoTimer, VoceStoria,
} from '../../src/types.ts';

describe('tipi condivisi', () => {
  it('AzioniSerie restituisce le promesse dei commit (C-03)', () => {
    expectTypeOf<AzioniSerie['imposta']>().returns.toEqualTypeOf<Promise<void>>();
    expectTypeOf<AzioniSerie['spunta']>().returns.toEqualTypeOf<Promise<void>>();
    expectTypeOf<AzioniSerie['imposta']>().parameters.toEqualTypeOf<[BersaglioCassetto, number | null]>();
    expectTypeOf<AzioniSerie['cella']>().returns.toEqualTypeOf<InfoCella | null>();
    expectTypeOf<Archivio['modifica']>().returns.toEqualTypeOf<Promise<void>>();
    expectTypeOf<Archivio['sostituisci']>().returns.toEqualTypeOf<Promise<void>>();
    expectTypeOf<Servizi['esegui']>().returns.toEqualTypeOf<void>();
    expectTypeOf<Servizi['esegui']>().parameter(1).toEqualTypeOf<() => void | Promise<void>>();
  });

  it('Contesto.daSeduta (C-05)', () => {
    expectTypeOf<Contesto['daSeduta']>().toEqualTypeOf<string | null>();
    expectTypeOf<Contesto['fuori']>().toEqualTypeOf<'prima' | 'dopo' | ''>();
  });

  it("TipoTimer con 'rampa' e campi del timer (C-13, C-18)", () => {
    expectTypeOf<TipoTimer>().toEqualTypeOf<'recupero' | 'plank' | 'riscaldamento' | 'stretching' | 'rampa'>();
    expectTypeOf<'rampa'>().toExtend<TipoTimer>();
    expectTypeOf<StatoTimer['sessId']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<OpzioniAvvioTimer['tipo']>().toEqualTypeOf<TipoTimer>();
    expectTypeOf<AllenamentoPerTimer['segnaPlank']>().parameter(5).toEqualTypeOf<string | null>();
    expectTypeOf<AllenamentoPerTimer['testoProssima']>().returns.toEqualTypeOf<string | null>();
  });

  it('SedutaPubblica = lista bianca (C-26)', () => {
    expectTypeOf<keyof SedutaPubblica>().toEqualTypeOf<CampoPubblico>();
    expectTypeOf<SedutaPubblica>().not.toHaveProperty('scartati');
    expectTypeOf<SedutaPubblica>().not.toHaveProperty('ancora');
    expectTypeOf<SedutaPubblica>().not.toHaveProperty('rampa');
    expectTypeOf<SedutaPubblica['scheda']>().toEqualTypeOf<number>();
    expectTypeOf<Sessione>().toExtend<SedutaPubblica>();
  });

  it('unioni discriminate', () => {
    expectTypeOf<Extract<EsercizioDef, { tipo: 'rt' }>['rtLimite']>().toEqualTypeOf<number>();
    expectTypeOf<Extract<EsercizioDef, { tipo: 'tempo' }>['w']>().not.toBeUndefined();
    expectTypeOf<EsCarico['w']>().toEqualTypeOf<Settimane | undefined>();
    expectTypeOf<Extract<EventoArchivio, { tipo: 'cambiato' }>['struttura']>().toEqualTypeOf<boolean>();
    expectTypeOf<Extract<EventoArchivio, { tipo: 'ricaricato' }>['perche']>()
      .toEqualTypeOf<'altra-finestra' | 'riapertura' | 'conflitto' | 'errore'>();
    expectTypeOf<Extract<EsitoPrepara, { esito: 'serve-passphrase' }>['ritenta']>().returns.toEqualTypeOf<Promise<EsitoPrepara>>();
    expectTypeOf<Extract<EffettoSpunta, { tipo: 'timer' }>['timer']>().toEqualTypeOf<TipoTimer>();
    expectTypeOf<Extract<InfoProg, { tipo: 'ultima' }>['su']>().toEqualTypeOf<string | null>();
    expectTypeOf<Extract<VoceStoria, { nulla: true }>>().toHaveProperty('kg');
    expectTypeOf<[10, 'max']>().toExtend<RigaSerie>();
    expectTypeOf<[null, 8, 10]>().toExtend<RigaSerie>();
    expectTypeOf<{ rt: number }>().toExtend<TargetSerie>();
  });

  it('campi opzionali', () => {
    expectTypeOf<Sessione['rt']>().toEqualTypeOf<Record<string, DatoRT> | undefined>();
    expectTypeOf<Required<Sessione>['ancora']>().toEqualTypeOf<number>();
    expectTypeOf<Sessione['scheda']>().toEqualTypeOf<number>();
    expectTypeOf<SchedaDef['consigli']>().toEqualTypeOf<readonly string[] | undefined>();
  });

  it('il Catalogo restringe CatalogoMinimo', () => {
    expectTypeOf<Catalogo>().toExtend<CatalogoMinimo>();
    expectTypeOf<SchedaDef>().toExtend<SchedaMinima>();
    expectTypeOf<ReturnType<Catalogo['schedaPerData']>>().toEqualTypeOf<SchedaDef>();
  });
});
