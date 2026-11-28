// C-20, D-31 (contratto §9.3 P04/P12): ogni muscolo con verificato:false di landmark-rp.json compare nella sezione
// «IronHorse 2.0» di DA_VERIFICARE.md (regola del repo: ciò che non è confermato porta il badge e finisce lì), insieme
// alle altre voci di D-31: mappa muscolare, inventario dei dischi, protocolli della rampa, colori dei dischi.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import landmark from '../../src/data/landmark-rp.json';
import { MAPPA_VERIFICATA } from '../../src/dominio/muscoli.ts';

const FILE = fileURLToPath(new URL('../../../DA_VERIFICARE.md', import.meta.url));
const testo = readFileSync(FILE, 'utf8');
/** La sezione della palestra: dal suo titolo al titolo «## » successivo. */
const sezione = ((): string => {
  const i = testo.indexOf('\n## IronHorse 2.0');
  if (i < 0) return '';
  const j = testo.indexOf('\n## ', i + 1);
  return testo.slice(i, j < 0 ? undefined : j);
})();
const daVerificare = Object.entries(landmark as Record<string, { verificato: boolean }>)
  .filter(([, v]) => !v.verificato).map(([id]) => id);

describe('DA_VERIFICARE.md, sezione «IronHorse 2.0» (D-31)', () => {
  it('la sezione esiste', () => {
    expect(sezione).not.toBe('');
  });

  it('ci sono muscoli non verificati (oggi glutei e deltoidi laterali)', () => {
    expect(daVerificare.length).toBeGreaterThan(0);
  });

  it.each(daVerificare)('il landmark «%s» (verificato:false) è nella sezione', (id) => {
    expect(sezione).toContain('`' + id + '`');
  });

  it('nessun muscolo verificato è segnato come da verificare', () => {
    const verificati = Object.keys(landmark).filter((id) => !daVerificare.includes(id));
    for (const id of verificati) expect(sezione, id).not.toContain('`' + id + '`');
  });

  it('le altre voci di D-31: mappa (finché non verificata), dischi, rampa, colori', () => {
    if (!MAPPA_VERIFICATA) expect(sezione).toContain('contributi.json');
    expect(sezione).toContain('INVENTARIO_INIZIALE');
    expect(sezione).toContain('PROTOCOLLI');
    expect(sezione).toMatch(/Colori dei dischi sotto i 15 kg/);
  });
});
