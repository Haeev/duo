// Ceux qui jouent une scène y sont, du premier au dernier mot (audit du 28 décembre 2026):
// personne ne s'en va quand son planning change d'heure (C24), personne ne parle depuis son lit ou
// son comptoir (C23), et les fêtes n'ouvrent qu'une fois leurs orateurs arrivés (C64).
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  gapTo,
  obstaclesOnly,
  open,
  playThrough,
  quietAubrune,
  reopen,
  sceneNow,
  speakersOf,
} from './aides-scenes';

const content = obstaclesOnly(aubruneContent());
function ready(minutes: number, fact: string, point: string, day = 2): Sim {
  const first = quietAubrune(content, minutes, day);
  // Rouverte, la partie pose chacun à son poste: la scène ne trouve personne en chemin.
  open(first, fact);
  const sim = reopen(first);
  both(sim, point);
  wait(sim, 0.3);
  return sim;
}

describe('distribution des scènes', () => {
  it('un habitant ne quitte pas la scène quand son planning change d’heure (C24)', () => {
    const sim = ready(1131, 'aubrune.robe.coulee', 'mado-enclume');
    expect(sceneNow(sim)?.id).toBe('la-coulee');
    let far = 0;
    let crossed = false;
    playThrough(sim, 'la-coulee', {
      lineSeconds: 4,
      visit: (run) => {
        if (run.beat < 3) return;
        // L'heure est arrêtée pendant la scène: l'essai fait passer 19 h lui-même.
        if (run.beat === 5) sim.world.minutes = 1141;
        crossed ||= sim.world.minutes > 1140;
        far = Math.max(far, gapTo(sim, 'marthe'), gapTo(sim, 'honorine'));
      },
    });
    expect(crossed, 'la scène passe 19 h').toBe(true);
    expect(far).toBeLessThan(6);
    // La scène finie, Marthe reprend sa journée.
    wait(sim, 15);
    expect(gapTo(sim, 'marthe')).toBeGreaterThan(6);
  });

  it('deux acteurs envoyés au même point ne se posent pas l’un dans l’autre', () => {
    const sim = ready(900, 'aubrune.robe.coulee', 'mado-enclume');
    playThrough(sim, 'la-coulee', { until: 4 });
    const at = (id: string): { x: number; y: number } =>
      sim.world.places[AUBRUNE]?.villagers[id]?.body ?? { x: 0, y: 0 };
    const cast = ['mado', 'marthe', 'honorine'].map(at);
    for (const [i, a] of cast.entries())
      for (const b of cast.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.7);
  });

  it('une scène en attente d’un lieu ne retient personne à son poste (C24)', () => {
    const sim = quietAubrune(content, 700);
    both(sim, 'pl');
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    const entry = (): number | undefined =>
      sim.world.places[AUBRUNE]?.villagers.firmin?.life?.entry;
    wait(sim, 1);
    const before = entry();
    sim.world.minutes = 1330;
    wait(sim, 2);
    expect(sceneNow(sim)?.id).toBe('la-draisine');
    expect(entry()).not.toBe(before);
  });

  const played: readonly (readonly [
    scene: string,
    minutes: number,
    fact: string,
    point: string,
  ])[] = [
    ['la-coulee', 900, 'aubrune.robe.coulee', 'mado-enclume'],
    ['la-repetition-de-la-fanfare', 900, 'aubrune.fanfare.repetition', 'gr5'],
    ['le-geant-pale', 1390, 'aubrune.fantome.premier-guet', 'guet-moulin'],
    ['la-main-dans-la-pate', 1390, 'aubrune.fantome.second-guet', 'guet-moulin'],
  ];
  for (const [scene, minutes, fact, point] of played)
    it(`${scene}: ceux qui parlent sont là (C23)`, () => {
      const sim = ready(minutes, fact, point);
      expect(sceneNow(sim)?.id).toBe(scene);
      expect(speakersOf(sim, scene)).toEqual([]);
    });

  // Le bandeau des répliques couvre le bas de l'écran: qui parle se tient devant les joueurs.
  it('les sœurs et les cinq voyageurs sont à l’image quand ils parlent (C23, C04)', () => {
    const forge = ready(900, 'aubrune.robe.coulee', 'mado-enclume');
    expect(speakersOf(forge, 'la-coulee', 4, 3)).toEqual([]);
    const platform = quietAubrune(content, 600, 3, [], ['acte3.train2']);
    open(platform, 'aubrune.acte3.train-des-cinq');
    both(platform, 'quai');
    wait(platform, 0.3);
    expect(speakersOf(platform, 'le-train-des-cinq', 4, 3)).toEqual([]);
  });

  it('la scène finie, Berthe retourne se coucher (C23)', () => {
    const sim = ready(1390, 'aubrune.fantome.premier-guet', 'guet-moulin');
    playThrough(sim, 'le-geant-pale');
    both(sim, 'portail');
    wait(sim, 60);
    expect(sim.world.places[AUBRUNE]?.villagers.berthe?.life?.pose).toBe('lie');
  });

  it('les-pas-blancs: Mado est derrière sa forge (C23)', () => {
    const sim = ready(600, 'aubrune.essai', 'gr6');
    queueScene(contextOf(sim), 'les-pas-blancs', 0, HOOKS);
    expect(speakersOf(sim, 'les-pas-blancs')).toEqual([]);
  });

  const feasts: readonly (readonly [scene: string, day: number, point: string])[] = [
    ['les-lisses-en-fleurs', 13, 'pn-s'],
    ['les-marmites-de-la-place', 41, 'pl'],
    ['l-appel-du-registre', 55, 'quai'],
    ['la-cire-et-la-meche', 27, 'pv'],
  ];
  for (const [scene, day, point] of feasts)
    it(`${scene}: la fête attend ses orateurs (C64)`, () => {
      const sim = quietAubrune(content, 540, day, ['acte3.fini', 'soupe.fini']);
      both(sim, point);
      wait(sim, 20);
      let started = false;
      for (let i = 0; i < 200 && !started; i++) {
        wait(sim, 1);
        started = sceneNow(sim) !== null;
      }
      expect(sceneNow(sim)?.id).toBe(scene);
      expect(speakersOf(sim, scene)).toEqual([]);
    });
});
