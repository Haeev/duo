// « de » s'élide devant le prénom de l'autre joueur, aussi hors de l'interface: messages
// d'incompatibilité et reprise d'une sauvegarde partagent la règle de `src/elision.ts`.
import { describe, expect, it } from 'vitest';
import { fill } from '../src/elision';
import { DATA_SCHEMA } from '../src/etat/monde';
import { fill as fillInterface } from '../src/interface/textes';
import { COMPAT_TEXTS, compatText } from '../src/reseau/compatibilite';
import { restoreWorld } from '../src/sauvegarde/sauvegarde';
import { gameContent, MEMBERS } from './aides';
import { livedWorld } from './aides-sauvegarde';

const content = gameContent();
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
    const world = livedWorld(content);
    world.players[1].name = previous;
    const loaded = { dataSchema: DATA_SCHEMA, data: JSON.parse(JSON.stringify(world)) as unknown };
    const back = restoreWorld(content, loaded, [MEMBERS[0], { id: 'membre-c', name: 'Zoé' }]);
    expect(back.notice?.message).toContain(`Zoé prend la place ${said}.`);
  });

  it('l’interface remplit ses textes par la même fonction', () => {
    expect(fillInterface).toBe(fill);
  });

  it('un prénom s’écrit tel quel, une clé sans valeur reste', () => {
    expect(fill('Le jeu de {nom}, {inconnu}.', { nom: '$&' })).toBe('Le jeu de $&, {inconnu}.');
  });
});
