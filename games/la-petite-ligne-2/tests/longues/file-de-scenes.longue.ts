/**
 * Combien de fois la file des scènes sert-elle dans une partie ? Le robot de l'histoire joue le
 * prologue, les trois actes, les suites et va jusqu'à la fête du 13 de printemps; on relève chaque
 * scène mise en file: derrière quoi, combien de temps, et si elle est partie, oubliée ou écartée.
 *
 *   pnpm test:longues file-de-scenes     environ 60 minutes (3 590 s le 29 décembre 2026)
 *
 * Un relevé à la demande, jamais une garde: ni la suite rapide, ni une livraison ne l'attendent.
 * Le robot va où son étape l'envoie: il ne flâne pas. Relevé: `.atelier/robot/file-de-scenes.json`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import { SIM_DT } from '../../src/simulation/noyau/constantes';
import { createGame, FESTIVAL_SATURDAY, MAIN_LINES, SIDE_LINES } from './partie';

const OUT = join(import.meta.dirname, '../../.atelier/robot');

interface Stay {
  readonly scene: string;
  readonly at: string;
  readonly behind: string | null;
  readonly place: string;
  /** Le déclencheur a-t-il un lieu (`reach`) ? */
  readonly placed: boolean;
  seconds: number;
  end: 'partie' | 'heure passée' | 'écartée' | 'en file';
}

it('relève chaque passage dans la file', () => {
  // Écrit au fil de la partie: une passe d'une demi-heure se suit, et une passe coupée se lit.
  const game = createGame({
    onFlush: () => {
      write();
    },
  });
  const { robot } = game;
  const stays: Stay[] = [];
  const open = new Map<string, Stay>();
  let longest = 0;
  let scenes = 0;
  const write = (): void => {
    mkdirSync(OUT, { recursive: true });
    const report = { end: robot.clock(), scenes, longest, lines: game.lines, stays };
    writeFileSync(join(OUT, 'file-de-scenes.json'), JSON.stringify(report, null, 2));
  };
  const step = robot.step.bind(robot);
  robot.step = (...args) => {
    const before = robot.world.common.story?.scene?.id ?? null;
    const events = step(...args);
    const { story, place } = robot.world.common;
    const queue = story?.queue ?? [];
    longest = Math.max(longest, queue.length);
    scenes += events.filter((e) => e.type === 'scene_started').length;
    for (const id of queue) {
      const stay = open.get(id);
      if (stay !== undefined) stay.seconds += SIM_DT;
      else {
        const when = robot.sim.content.places[place]?.scenes[id]?.trigger?.when ?? [];
        const fresh: Stay = {
          scene: id,
          at: robot.clock(),
          behind: story?.scene?.id ?? before,
          place,
          placed: when.some((c) => c.type === 'reach'),
          seconds: 0,
          end: 'en file',
        };
        open.set(id, fresh);
        stays.push(fresh);
      }
    }
    for (const [id, stay] of open) {
      if (queue.includes(id)) continue;
      open.delete(id);
      const started = events.some((e) => e.type === 'scene_started' && e.scene === id);
      const missed = events.some((e) => e.type === 'scene_ended' && e.scene === id && e.missed);
      stay.end = started ? 'partie' : missed ? 'heure passée' : 'écartée';
    }
    return events;
  };
  try {
    game.play([...MAIN_LINES, ...SIDE_LINES]);
    game.liveUntilDay(FESTIVAL_SATURDAY);
  } finally {
    write();
  }
  expect(scenes).toBeGreaterThan(0);
  expect(stays.filter((s) => s.end === 'écartée')).toEqual([]);
}, 5_400_000);
