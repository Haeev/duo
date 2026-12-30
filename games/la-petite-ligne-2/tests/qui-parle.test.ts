// Dans une conversation, seul parle l'habitant à qui l'on s'adresse, ou le joueur (VN02): la bulle
// montre le portrait de celui qui parle, et un troisième, ailleurs dans le bourg, y paraîtrait.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { gameContent } from './aides';
import { openHautefonte } from './aides-hautefonte';

function strangers(content: Content): string[] {
  return Object.values(content.places)
    .filter((place) => !place.def.id.startsWith('essai-'))
    .flatMap((place) =>
      place.dialogues.flatMap((d) =>
        Object.entries(d.nodes).flatMap(([id, node]) =>
          node.kind === 'line' && node.speaker !== 'player' && node.speaker !== d.villager
            ? [`${place.def.id}/${d.id}#${id}: ${node.speaker}`]
            : [],
        ),
      ),
    );
}

describe('qui parle dans une conversation', () => {
  it('lieux livrés: l’habitant du dialogue ou le joueur, personne d’autre', () => {
    expect(strangers(gameContent())).toEqual([]);
  });

  it('Hautefonte montée: de même', async () => {
    const content = await openHautefonte();
    expect(content.places.hautefonte?.dialogues.length ?? 0).toBeGreaterThan(5);
    expect(strangers(content)).toEqual([]);
  }, 60_000);

  it('Lucie rapporte les mots de Firmin, qui n’est pas là', () => {
    const letter = gameContent().places.aubrune?.dialogues.find((d) => d.id === 'lucie-lettre');
    expect(letter?.nodes.fin).toMatchObject({ kind: 'line', speaker: 'lucie' });
    expect(JSON.stringify(letter?.nodes)).not.toMatch(/derrière toi/);
  });
});
