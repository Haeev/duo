// Portraits d'Hautefonte: le lieu n'est pas livré, `portraits-habitants.test.ts` ne le voit pas.
// Même exigence pour les habitants écrits dans `donnees-src/lieux/hautefonte/`.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  hasDrawnPortrait,
  loadPortraits,
  portraitMarkup,
  PORTRAIT_MOODS,
} from '../src/interface/portrait';
import { storyFiles } from './aides-hautefonte';

const villagers = Object.entries(storyFiles())
  .filter(([file]) => file.includes('/habitants/'))
  .map(([, data]) => data.id as string);

describe('portraits d’Hautefonte', () => {
  beforeAll(async () => {
    await loadPortraits();
  });

  it('chaque habitant a son portrait dessiné, en cinq expressions', () => {
    expect(villagers).toContain('nanou');
    for (const id of villagers) {
      expect(hasDrawnPortrait(id), `${id}: portrait provisoire`).toBe(true);
      const svg = portraitMarkup(id);
      for (const mood of PORTRAIT_MOODS)
        expect(svg, `${id}: expression ${mood}`).toContain(`class="expr expr--${mood}"`);
    }
  });
});
