// Falot des gardes: une lampe courte par joueur, la nuit, dans les seuls lieux qui le déclarent.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { PAQUET } from '../../outils/lieu/source';
import { ContentError, loadContent } from '../../src/donnees/charger';
import { PlaceSchema, type PlaceDef } from '../../src/donnees/schemas/lieu';
import { evaluateAll } from '../../src/simulation/regles/conditions';
import { remember } from '../../src/simulation/regles/memoire';
import { ambianceAt, gameAmbiances } from '../../src/rendu/encre/ambiances';
import { lampPower, MAX_LAMPS, type Lamp } from '../../src/rendu/encre/matiere';
import { LampSlots } from '../../src/rendu/encre/places-de-lampes';
import { Falots } from '../../src/rendu/falots';
import { gameContent, gameDataFiles, newSim } from '../aides';
import { contextOf } from '../aides-l3';

const PLACE = 'essai-gare';
const FACT = 'essai.falot.silence';
const LANTERN = {
  radius: 2,
  gain: 0.33,
  dims: [{ when: [{ type: 'remembered', key: FACT, equals: true }], share: 0.25 }],
};

/** Un lieu factice: la fiche d'essai et son seul champ `lantern` de plus. */
function withLantern(lantern: unknown): PlaceDef {
  const files = gameDataFiles();
  const file = `lieux/${PLACE}/lieu.json`;
  const content = loadContent({ ...files, [file]: { ...(files[file] as object), lantern } });
  const def = content.places[PLACE]?.def;
  if (def === undefined) throw new Error('lieu factice absent');
  return def;
}

const at = (player: 0 | 1): { x: number; y: number } => ({ x: 10 + player * 0.6, y: 20 });
const flat = (): number => 0;
const never = (): boolean => false;

describe('falot des gardes', () => {
  it('sans déclaration, aucune lampe: tous les lieux d’aujourd’hui', () => {
    const waiting = ['combe-veilleuse', 'hautefonte'].map((place) =>
      v.parse(
        PlaceSchema,
        JSON.parse(
          readFileSync(
            path.join(PAQUET, 'donnees-src', 'lieux', place, 'lieu-du-jeu.json'),
            'utf8',
          ),
        ),
      ),
    );
    const defs = [...Object.values(gameContent().places).map((place) => place.def), ...waiting];
    expect(defs.map((def) => def.id)).toContain('aubrune');
    for (const def of defs) {
      const falots = new Falots();
      falots.setPlace(def.lantern);
      falots.update(1, at, flat, never);
      expect(falots.lamps, def.id).toHaveLength(0);
    }
  });

  it('gabarit: un lieu factice le déclare, chaque joueur a le sien et il le suit', () => {
    const falots = new Falots();
    falots.setPlace(withLantern(LANTERN).lantern);
    falots.update(1 / 60, at, () => 8, never);
    const [first, second] = falots.lamps;
    expect(first).toMatchObject({ x: 10, z: 20, radius: 2, gain: 0.33, share: 1, shadow: false });
    expect(first?.y).toBeCloseTo(8.85, 6);
    expect(second?.x).toBeCloseTo(10.6, 6);
    falots.update(1 / 60, (p) => (p === 0 ? { x: 14, y: 25 } : null), flat, never);
    // Le même objet d'une image à l'autre: il garde sa place de lumière sans fondu.
    expect(falots.lamps[0]).toBe(first);
    expect(first).toMatchObject({ x: 14, z: 25 });
    expect(second?.x).toBeGreaterThan(1000);
  });

  it('allumé la nuit, éteint le jour', () => {
    const falots = new Falots();
    falots.setPlace(withLantern(LANTERN).lantern);
    falots.update(1, at, flat, never);
    const lamp = falots.lamps[0];
    if (lamp === undefined) throw new Error('falot absent');
    const power = (minutes: number): number =>
      lampPower(
        ambianceAt(gameAmbiances(), {
          sheet: 'combe-printemps',
          minutes,
          indoor: 0,
          weather: 'clear',
        }).lamps,
        lamp,
      );
    expect(power(12 * 60)).toBe(0);
    expect(power(17 * 60)).toBe(0);
    expect(power(23 * 60)).toBe(1);
  });

  it('un fait le baisse en fondu, et le rend quand il s’en va', () => {
    const def = withLantern(LANTERN);
    const sim = newSim();
    const falots = new Falots();
    falots.setPlace(def.lantern);
    const step = (seconds: number): number | undefined => {
      falots.update(seconds, at, flat, (actor, when) =>
        evaluateAll({ world: sim.world, content: sim.content, actor }, when),
      );
      return falots.lamps[0]?.share;
    };
    expect(step(1)).toBe(1);
    remember(contextOf(sim), FACT, true, 'duo');
    const middle = step(0.5) ?? 0;
    expect(middle).toBeGreaterThan(0.25);
    expect(middle).toBeLessThan(1);
    expect(step(5)).toBe(0.25);
    remember(contextOf(sim), FACT, false, 'duo');
    expect(step(5)).toBe(1);
    // Arrivée dans le lieu pendant la scène: sa part tout de suite.
    remember(contextOf(sim), FACT, true, 'duo');
    falots.setPlace(undefined);
    falots.setPlace(def.lantern);
    expect(step(1 / 60)).toBe(0.25);
  });

  it('prend deux des six places de lumière, les quatre autres restent au décor', () => {
    const falots = new Falots();
    falots.setPlace(withLantern(LANTERN).lantern);
    falots.update(1, at, flat, never);
    const street: Lamp[] = [0, 1, 2, 3, 4, 5, 6].map((i) => ({
      x: 12 + i * 3,
      y: 3,
      z: 20,
      radius: 5,
      shadow: false,
    }));
    const slots = new LampSlots(MAX_LAMPS, { fadeSeconds: 0.5, reach: 26 });
    slots.update([...street, ...falots.lamps], 10.3, 20, 1, true, () => true);
    expect(slots.lamps).toHaveLength(MAX_LAMPS);
    expect(slots.lamps.filter((lamp) => falots.lamps.some((own) => own === lamp))).toHaveLength(2);
  });

  it('refuse une déclaration fausse: rayon trop grand, condition inconnue', () => {
    expect(() => withLantern({ ...LANTERN, radius: 9 })).toThrow(ContentError);
    expect(() =>
      withLantern({
        ...LANTERN,
        dims: [{ when: [{ type: 'item_in_bag', item: 'objet-inconnu', count: 1 }], share: 0 }],
      }),
    ).toThrow(/falot/);
  });
});
