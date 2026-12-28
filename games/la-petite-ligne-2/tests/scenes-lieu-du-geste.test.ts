// Le geste d'une scène se fait là où l'objectif envoie les joueurs (revue du lot A, AR21, AR28): la
// jauge ne se remplit jamais ailleurs, et la consigne dit où aller, porte comprise.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { sceneCardModel } from '../src/interface/histoire/modele';
import { areaAt } from '../src/simulation/lieux/traversee';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { gestureTakesKey } from '../src/simulation/scenes/attente';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  playThrough,
  quietAubrune,
  sceneNow,
  stepHeld,
} from './aides-scenes';

const content = aubruneContent();
const place = content.places[AUBRUNE];
if (place === undefined) throw new Error(AUBRUNE);

/** Pièce que nomment un objectif, un rôle ou une consigne; rien de tout cela: dehors. */
const ROOMS: readonly (readonly [words: RegExp, area: string])[] = [
  [/chambre des cloches|haut du clocher/i, 'eglise-clocher'],
  [/dans la chambre|plancher|sous la lame/i, 'maison-rdc'],
  [/dans la cabine|levier/i, 'poste-cabine'],
  [/dans la halte|au guichet|casier/i, 'halte'],
  [/tunnel|dernière niche/i, 'tunnel'],
];

function trappe(): Sim {
  const sim = quietAubrune(content, 700, 3);
  both(sim, 'hd');
  queueScene(contextOf(sim), 'la-trappe', 0, HOOKS);
  wait(sim, 0.1);
  playThrough(sim, 'la-trappe', { until: 1 });
  const beats = place?.scenes['la-trappe']?.beats ?? [];
  const at = beats.findIndex((b) => b.do === 'await');
  for (let i = 0; i < 1200 && sceneNow(sim)?.beat !== at; i++) stepHeld(sim, [], true);
  expect(sceneNow(sim)?.beat).toBe(at);
  return sim;
}

/** Pose un joueur dans la chambre ouest de la maison (moitié du plan où est la trappe). */
function inBedroom(sim: Sim, player: PlayerIndex): void {
  const at = place?.interiors.find((i) => i.id === 'maison-rdc')?.at;
  if (at === undefined) throw new Error('maison-rdc');
  sim.world.players[player].body.x = at.x + 1.5 + player;
  sim.world.players[player].body.y = at.y + 2.5;
}

describe('lieu des gestes de scène', () => {
  it('chaque geste se fait dans la pièce que nomme sa consigne, son rôle ou l’objectif', () => {
    const wrong: string[] = [];
    for (const line of Object.values(place.quests))
      for (const step of line.chapters.flatMap((c) => c.steps)) {
        const seen = step.done.find((c) => c.type === 'scene_seen');
        const scene = seen === undefined ? undefined : place.scenes[seen.scene];
        for (const beat of scene?.beats ?? []) {
          if (beat.do !== 'await') continue;
          for (const part of beat.parts) {
            const role = part.role === 'any' ? '' : (scene?.roles?.[part.role] ?? '');
            // La consigne d'abord, puis le rôle, puis l'objectif: le plus précis l'emporte.
            const named = [part.hint, role, scene?.roles === null ? step.objective : ''];
            const room = named.map((t) => ROOMS.find(([w]) => w.test(t))?.[1]).find(Boolean) ?? '';
            for (const c of part.done) {
              if (c.type !== 'reach') continue;
              const at = place.map.points[c.point];
              const area = at === undefined ? '?' : areaAt(place, at.x, at.y);
              if (area !== room)
                wrong.push(
                  `${scene?.id ?? ''} « ${part.hint} »: ${area || 'dehors'}, dit ${room || 'dehors'}`,
                );
            }
          }
        }
      }
    expect(wrong).toEqual([]);
  });

  it('les rendez-vous de la cachette d’Émile sont dans le tunnel, à portée l’un de l’autre', () => {
    for (const name of ['tu1', 'tu2', 'tu3']) {
      const at = place.map.points[name] ?? { x: 0, y: 0 };
      expect(areaAt(place, at.x, at.y), name).toBe('tunnel');
    }
  });

  it('près du lit et de la cuisine, la touche d’action reste celle de tous les jours (AS03)', () => {
    const sim = trappe();
    for (const name of ['maison-lit-g', 'maison-lit-d', 'maison-cuisine']) {
      both(sim, name);
      for (const p of [0, 1] as const) expect(gestureTakesKey(sim, p), name).toBe(false);
    }
    both(sim, 'maison-trappe');
    for (const p of [0, 1] as const) expect(gestureTakesKey(sim, p)).toBe(true);
  });

  it('la trappe se lève dans la chambre, à deux', () => {
    const sim = trappe();
    for (const p of [0, 1] as const) inBedroom(sim, p);
    const beat = sceneNow(sim)?.beat ?? -1;
    for (let i = 0; i < 100; i++) stepHeld(sim, [0, 1]);
    expect(sceneNow(sim)?.beat).toBeGreaterThan(beat);
  });

  it('hors du rendez-vous, la jauge reste vide et la consigne montre la porte', () => {
    const sim = trappe();
    both(sim, 'hd');
    for (let i = 0; i < 60; i++) stepHeld(sim, [0, 1]);
    const row = sceneCardModel(sim.world, content, 0)?.rows.find((r) => r.who === 'me');
    expect(row?.gesture).toMatchObject({ progress: 0, down: false });
    const target = row?.gesture?.target;
    const door = place.map.doors?.['porte-maison-maison-rdc'] ?? { x: 0, y: 0 };
    expect(target).toBeDefined();
    expect(Math.hypot((target?.x ?? 0) - door.x, (target?.y ?? 0) - door.y)).toBeLessThan(2);
    expect(target?.distance).toBeLessThan(8);
    // Dedans, plus rien à montrer: on y est.
    inBedroom(sim, 0);
    const there = sceneCardModel(sim.world, content, 0)?.rows.find((r) => r.who === 'me')?.gesture;
    expect(there?.target?.distance ?? 0).toBeLessThanOrEqual(there?.target?.radius ?? 0);
  });
});
