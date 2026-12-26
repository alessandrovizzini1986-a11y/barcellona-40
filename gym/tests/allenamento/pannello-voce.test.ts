// Pannello voce (INV-139; «Tactical Dark Forge», decisione 7, «Voce e suoni»): il livello della voce regola anche i suoni, quindi
// il pannello c'è anche senza speechSynthesis (per spegnere i suoni), senza il bottone di prova della voce.
import { describe, expect, it } from 'vitest';
import { ATTIVA_NOTIFICHE, LIMITE_NATIVO, SENZA_ITALIANO, pannelloSchermo, pannelloVoce } from '../../src/ui/allenamento/pannello-voce.ts';
import { testo } from '../../src/ui/testi.ts';

const livelli = (h: string): string[] => [...h.matchAll(/<button data-a="voce" data-v="(\w+)" class="(\w*)" aria-pressed="(\w+)">(\w+)</g)]
  .map((m) => m.slice(1).join(' '));

describe('pannelloVoce', () => {
  it('con la sintesi vocale: come prima, «🔊 Voce», tre livelli col corrente acceso e la prova della voce', () => {
    const h = pannelloVoce(true, 'bassa');
    expect(h.startsWith('<div class="voce"><span>🔊 Voce</span>')).toBe(true);
    expect(h).toContain('<div class="seg" role="group" aria-label="Volume della voce">');
    expect(livelli(h)).toEqual(['off  false Off', 'bassa on true Bassa', 'media  false Media']);
    expect(h).toContain('<button class="prova" data-a="voceprova" aria-label="Prova la voce">▶︎</button>');
  });

  it('senza speechSynthesis il pannello resta, si chiama «Suoni» (titolo e gruppo) e non ha la prova della voce', () => {
    const h = pannelloVoce(false, 'off');
    expect(h.startsWith('<div class="voce"><span>🔊 Suoni</span>')).toBe(true);
    expect(h).toContain('<div class="seg" role="group" aria-label="Volume dei suoni">');
    expect(h).not.toContain('Volume della voce');
    expect(livelli(h)).toEqual(['off on true Off', 'bassa  false Bassa', 'media  false Media']);
    expect(h).not.toContain('voceprova');
    expect(h.endsWith('</div></div>')).toBe(true);
  });

  it('app Android senza voce italiana: sotto il pannello una riga dice come installarla; il resto è uguale', () => {
    const h = pannelloVoce(true, 'bassa', true);
    expect(h).toBe(pannelloVoce(true, 'bassa') + '<p class="limite">' + SENZA_ITALIANO.replace('\'', '&#39;') + '</p>');
    expect(SENZA_ITALIANO).toBe('Sul telefono manca la voce italiana: Impostazioni → Sintesi vocale → installa l\'italiano.');
    expect(pannelloVoce(true, 'bassa', false)).not.toContain('limite');
  });
});

describe('pannelloSchermo: la riga sotto dice ciò che succede a telefono bloccato', () => {
  const riga = (h: string): string => /<p class="limite">([^<]*)<\/p>/.exec(h)?.[1] ?? '';
  it('nel browser: la riga di sempre, senza bottoni in più', () => {
    const h = pannelloSchermo('seduta');
    expect(riga(h)).toBe(testo('schermo.limite'));
    expect(h).not.toContain('data-a="notifiche"');
  });
  it('app Android col permesso delle notifiche: avvisa il guscio, e dice di che cosa (non di EMOM e AMRAP)', () => {
    const h = pannelloSchermo('timer', 'notifica');
    expect(riga(h)).toBe(LIMITE_NATIVO.notifica);
    expect(riga(h)).toBe('A telefono bloccato ti avviso alla fine del recupero e della tenuta, non durante EMOM e AMRAP: tieni attive le notifiche di IronHorse.');
    expect(h).not.toContain('data-a="notifiche"');
  });
  it('notifiche spente: solo a voce (o niente: voce su Off, o sintesi vocale che sul telefono manca), e «Attiva le notifiche»', () => {
    for (const k of ['voce', 'niente', 'muto'] as const) {
      const h = pannelloSchermo('seduta', k);
      expect(riga(h)).toBe(LIMITE_NATIVO[k]);
      expect(h).toContain('<button type="button" class="attiva" data-a="notifiche">' + ATTIVA_NOTIFICHE + '</button></div>');
    }
    expect(LIMITE_NATIVO.voce).toContain('solo a voce');
    expect(LIMITE_NATIVO.niente).toContain('non ti avviso');
    expect(LIMITE_NATIVO.muto).toBe('Le notifiche di IronHorse sono spente e sul telefono manca la voce: a telefono bloccato a fine recupero non ti avviso.');
  });
});
