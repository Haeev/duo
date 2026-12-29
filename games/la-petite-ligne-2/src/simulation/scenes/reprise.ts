/**
 * Reprise d'une partie écrite avant que les scènes n'appellent leurs rames (0.24.0): `story.train`
 * y manque. La rame qu'une scène en cours a déjà annoncée, ou que son fait retient encore à quai
 * (Rosalie après « La pendule repart »), est remise à l'arrêt. Une partie d'aujourd'hui a son
 * champ, ou n'a pas de rame à remettre: rien ne change pour elle.
 */
import type { SceneDef, SceneRun } from '../../donnees/schemas/scene';
import type { WorldState } from '../../etat/monde';
import { calledTrain } from '../monde/trains-appeles';
import type { SimContext } from '../noyau/systemes';
import { sceneSeenOn } from '../quetes/faits';
import { restoreTrain } from './trains';

const mended = new WeakSet<WorldState>();

type TrainBeat = Extract<SceneDef['beats'][number], { do: 'train' }>;

function trainBeats(def: SceneDef, before: number): TrainBeat[] {
  return def.beats.slice(0, before).filter((beat) => beat.do === 'train');
}

/** Au premier contrôle après l'ouverture de la partie. */
export function mendTrains(sim: SimContext): void {
  const { world } = sim;
  if (mended.has(world)) return;
  mended.add(world);
  const place = world.common.place;
  if (calledTrain(sim, place) !== null) return;
  const scenes = sim.content.places[place]?.scenes ?? {};
  const run: SceneRun | null = world.common.story?.scene ?? null;
  const def = run?.place === place ? scenes[run.id] : undefined;
  if (run !== null && def !== undefined) {
    const beats = trainBeats(def, run.beat);
    const call = beats.find((beat) => beat.move === 'arrive');
    if (call?.event !== undefined && !beats.some((beat) => beat.move === 'leave')) {
      restoreTrain(sim, place, def.id, call.event, call.while ?? null);
      return;
    }
  }
  for (const scene of Object.values(scenes))
    for (const beat of trainBeats(scene, scene.beats.length)) {
      if (beat.event === undefined || beat.while === undefined) continue;
      const fact = world.progress.memory[beat.while];
      // Vrai depuis le jour de cette scène: c'est elle qui l'a écrit, pas le calendrier.
      if (fact?.v !== true || fact.day !== sceneSeenOn(world, place, scene.id)) continue;
      restoreTrain(sim, place, scene.id, beat.event, beat.while);
      return;
    }
}
