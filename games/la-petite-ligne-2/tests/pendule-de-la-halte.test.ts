/**
 * La pendule du quai (constat C37 de l'audit du 28 décembre 2026): elle regarde le quai, à l'ouest
 * de la halte, et montre l'heure où l'histoire l'a arrêtée.
 */
import { readFileSync } from 'node:fs';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { BuildingSheetSchema } from '../src/donnees/schemas/batiment';

const lire = (chemin: string): unknown =>
  JSON.parse(readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8')) as unknown;
const fiche = v.parse(BuildingSheetSchema, lire('donnees/lieux/aubrune/batiments/halte.json'));
const pendules = (fiche.options ?? []).filter((o) => o.piece === 'pendule');

describe('pendule de la halte', () => {
  it('est unique, en fronton au-dessus de l’auvent, sur la façade du quai, arrêtée sur 5 h 12', () => {
    const plan = v.parse(
      v.object({
        batiments: v.array(
          v.object({
            id: v.string(),
            rect: v.tuple([v.number(), v.number(), v.number(), v.number()]),
          }),
        ),
      }),
      lire('donnees/lieux/aubrune/plan.json'),
    );
    const rect = (id: string): readonly number[] =>
      plan.batiments.find((b) => b.id === id)?.rect ?? [];
    const [quaiX = 0, , quaiL = 0] = rect('quai_b');
    expect(quaiL).toBeGreaterThan(0);
    // Le quai finit à l'ouest de la halte: la façade qui le regarde est celle de l'ouest.
    expect(quaiX + quaiL).toBeLessThanOrEqual(rect('halte')[0] ?? 0);
    expect(pendules).toHaveLength(1);
    expect(pendules[0]).toMatchObject({ facade: 'ouest', forme: 'fronton', heure: '5:12' });
    // Au-dessus de l'auvent: même façade, même axe.
    const auvents = (fiche.options ?? []).filter((o) => o.piece === 'auvent');
    expect(auvents.map((o) => [o.facade, o.position])).toEqual([
      [pendules[0]?.facade, pendules[0]?.position],
    ]);
  });

  it('l’heure d’une horloge est facultative et refusée si elle ne se lit pas', () => {
    const avec = (heure?: string): boolean =>
      v.safeParse(BuildingSheetSchema, {
        ...fiche,
        options: [{ piece: 'pendule', facade: 'sud', ...(heure === undefined ? {} : { heure }) }],
      }).success;
    expect(['5:12', '05:12', '23:59', undefined].map(avec)).toEqual([true, true, true, true]);
    expect(['24:00', '5:60', '5h12', ''].map(avec)).toEqual([false, false, false, false]);
  });
});
