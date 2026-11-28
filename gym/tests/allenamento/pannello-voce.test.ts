// Pannello voce (INV-139; «Tactical Dark Forge», decisione 7, «Voce e suoni»): il livello della voce regola anche i suoni, quindi
// il pannello c'è anche senza speechSynthesis (per spegnere i suoni), senza il bottone di prova della voce.
import { describe, expect, it } from 'vitest';
import { pannelloVoce } from '../../src/ui/allenamento/pannello-voce.ts';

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
});
