// « de » s'élide devant le prénom de l'autre joueur, aussi hors de l'interface: messages
// d'incompatibilité et reprise d'une sauvegarde partagent la règle de `src/elision.ts`.
import { describe, expect, it } from 'vitest';
import { fill } from '../src/elision';
import { COMPAT_TEXTS, compatText } from '../src/reseau/compatibilite';
import { fillText, SAVE_TEXTS } from '../src/sauvegarde/textes';

const NAMES = [
  ['Ada', 'd’Ada'],
  ['Élise', 'd’Élise'],
  ['Hugo', 'd’Hugo'],
  ['Camille', 'de Camille'],
  ['Yann', 'de Yann'],
] as const;

describe('le prénom de l’autre après « de »', () => {
  it.each(NAMES)('%s: incompatibilité', (name, said) => {
    const older = { self: '1.0.0', peer: '1.1.0' };
    expect(compatText({ kind: 'self-older', ...older }, name)).toContain(`sur celui ${said},`);
    expect(compatText({ kind: 'peer-older', ...older }, name)).toContain(`Le jeu ${said} a`);
    expect(compatText({ kind: 'peer-older', ...older }, name)).toContain(`: ${name} ferme Duo`);
    expect(fill(COMPAT_TEXTS.rejected, { nom: name })).toContain(`celui ${said} ne`);
  });

  it.each(NAMES)('%s: place reprise dans une sauvegarde', (previous, said) => {
    expect(fillText(SAVE_TEXTS.replacedGuest, { name: 'Zoé', previous })).toContain(
      `Zoé prend la place ${said}.`,
    );
  });

  it('un prénom s’écrit tel quel, une clé sans valeur reste', () => {
    expect(fill('Le jeu de {nom}, {inconnu}.', { nom: '$&' })).toBe('Le jeu de $&, {inconnu}.');
  });
});
