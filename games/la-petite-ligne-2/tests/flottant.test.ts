// Décor flottant (champ `placement.floats`): posé sur une case d'eau, il est rendu à la surface de
// l'eau, pas sur le fond. Test court: un décor flottant factice tiré du gabarit des meubles, sans
// autre code, se pose sur l'eau au rendu et reste au sol sur la terre.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MeshStandardMaterial } from 'three';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { PAQUET } from '../outils/lieu/source';
import { stripComments } from '../outils/nouveau';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { PropSchema } from '../src/donnees/schemas/meuble';
import { describePlace, floats } from '../src/rendu/lieu/description';
import { PlaceScene } from '../src/rendu/lieu/lieu';
import { gameContent } from './aides';

const content = gameContent();

/** Le gabarit des meubles, devenu un décor flottant: seuls l'identifiant et la pose changent. */
function flotteurFactice(): Record<string, unknown> {
  const gabarit = JSON.parse(
    stripComments(readFileSync(path.join(PAQUET, 'donnees', '_gabarits', 'meuble.jsonc'), 'utf8')),
  ) as Record<string, unknown>;
  return {
    ...gabarit,
    id: 'flotteur-factice',
    model: 'water-lilies',
    solid: false,
    placeable: false,
    bricks: [],
    placement: { family: 'nature', floats: true },
  };
}

/** Surface de l'eau factice: les cases de x < 10 sont de l'eau, à -0,3 m; le fond est à -0,6 m. */
const SURFACE = -0.3;
const waterAt = (x: number): number | null => (x < 10 ? SURFACE : null);
const heightAt = (x: number): number => (x < 10 ? -0.6 : 0.02);

describe('décor flottant', () => {
  it('la fiche des nénuphars se dit flottante, une fiche ordinaire non', () => {
    const lilies = content.props.nenuphars;
    const rock = content.props['rocher-moussu'];
    if (lilies === undefined || rock === undefined) throw new Error('fiches absentes');
    expect(floats(lilies)).toBe(true);
    expect(floats(rock)).toBe(false);
  });

  it('un flotteur factice posé sur l’eau est rendu à la surface, sur la terre au sol', () => {
    const def = v.parse(PropSchema, flotteurFactice());
    const place = Object.values(content.places).find((p) => p.def.id === 'aubrune');
    if (place === undefined) throw new Error('lieu absent: aubrune');
    const objects = [
      { id: 'sur-l-eau', type: def.id, x: 4.5, y: 4.5, rotation: 0 as const },
      { id: 'sur-la-terre', type: def.id, x: 14.5, y: 4.5, rotation: 0 as const },
      { id: 'rocher-sur-l-eau', type: 'rocher-moussu', x: 5.5, y: 4.5, rotation: 0 as const },
    ];
    const factice: PlaceContent = { ...place, map: { ...place.map, objects }, interiors: [] };
    const avecFlotteur: Content = { ...content, props: { ...content.props, [def.id]: def } };
    const description = describePlace(avecFlotteur, factice, [], undefined, false);
    const volume = (id: string): (typeof description.volumes)[number] | undefined =>
      description.volumes.find((vol) => vol.id === id);
    expect(volume('sur-l-eau')?.floats).toBe(true);
    expect(volume('rocher-sur-l-eau')?.floats).toBeUndefined();

    const scene = new PlaceScene(
      description,
      { ground: new MeshStandardMaterial(), standIn: new MeshStandardMaterial() },
      null,
      false,
      heightAt,
      waterAt,
    );
    const y = (id: string): number | undefined => scene.root.getObjectByName(id)?.position.y;
    expect(y('sur-l-eau')).toBeCloseTo(SURFACE, 6);
    expect(y('sur-la-terre')).toBeCloseTo(0.02, 6);
    // Un décor ordinaire reste sur le fond: seule la fiche flottante change de règle.
    expect(y('rocher-sur-l-eau')).toBeCloseTo(-0.6, 6);
  });
});
