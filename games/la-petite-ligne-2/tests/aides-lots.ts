/** Lots des lieux dans les tests: partager des fiches comme le fait la fabrication (ADR 0029). */
import type { PlaceLot } from '../outils/lots-lieux';
import { storyOf } from '../src/simulation/quetes/faits';
import type { Sim } from '../src/simulation/noyau/pas';
import { wait } from './aides-l3';

export type Files = Record<string, unknown>;

/** Les fiches du démarrage et le lot de chaque lieu à lots. */
export function shareAll(
  files: Files,
  lots: readonly Pick<PlaceLot, 'place' | 'props'>[],
): { start: Files; lotOf: (place: string) => Files } {
  const start: Files = {};
  const byPlace = new Map<string, Files>(lots.map(({ place }) => [place, {}]));
  for (const [file, value] of Object.entries(files)) {
    const owner = lots.find(
      ({ place, props }) =>
        (file.startsWith(`lieux/${place}/`) && file !== `lieux/${place}/lieu.json`) ||
        props.includes(`/donnees/${file}`),
    );
    const table = owner === undefined ? start : byPlace.get(owner.place);
    if (table !== undefined) table[file] = value;
  }
  return { start, lotOf: (place) => byPlace.get(place) ?? {} };
}

/** L'histoire demande le départ, sans attendre la fin des scènes du premier matin. */
export function askToLeave(sim: Sim, to: string, ending: string | null): void {
  wait(sim, 0.2);
  const story = storyOf(sim.world);
  story.scene = null;
  story.queue = [];
  story.departure = { to, since: sim.world.tick, ending };
}
