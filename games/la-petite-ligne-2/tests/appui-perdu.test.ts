// L'appui qui suit la prise d'un objet au sol: ce qui est retenu, ce qui répond, ce qui se voit (KB04,
// KC05, KC06).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { interiorAt } from '../src/simulation/lieux/portes';
import { UI_TUNING } from '../src/interface/reglages';
import { newSim } from './aides';
import { installDom } from './aides-dom';
import { FRAME, heldLot, machine } from './aides-ecrans-tardifs';
import { contentWith } from './aides-l3';
import { run, send } from './aides-noyau';

const CONTENT = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
const PLACE = CONTENT.places.aubrune;
if (PLACE === undefined) throw new Error('Aubrune absente');
/** La porte de la maison du garde, vue du dedans: elle est à l'est. */
const seuil = PLACE.map.doors?.['maison-rdc-porte'] ?? { x: 0, y: 0 };

/** Joueur 0 à `recul` m de la porte, tourné vers elle, une pile à 0,3 m devant lui, déjà visée. */
function devantLaPile(recul: number, porte = seuil): Sim {
  const sim = newSim(CONTENT);
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
  sim.world.players[0].body = { x: porte.x - recul, y: porte.y, facing: 0, speed: 0 };
  sim.world.places.aubrune?.ground.push({
    id: 901,
    stack: { item: 'bois', count: 1 },
    x: porte.x - recul + 0.3,
    y: porte.y,
  });
  run(sim, 0.1);
  expect(sim.world.players[0].aim).toBe('sol-901');
  return sim;
}
/** L'autre joueur prend la pile. */
const prise = (sim: Sim): void => {
  sim.world.places.aubrune?.ground.pop();
  run(sim, 1 / SIM_HZ);
};
const appui = (sim: Sim): GameEvent[] => send(sim, 0, { type: 'act', tick: sim.world.tick });
const dedans = (sim: Sim): boolean => {
  const { body } = sim.world.players[0];
  return interiorAt(PLACE, body.x, body.y) !== null;
};

describe('chez l’hôte', () => {
  it('KC05: une porte qui entre à portée juste après la prise répond tout de suite', () => {
    const sim = devantLaPile(2.2);
    prise(sim);
    expect(sim.world.players[0].aim).not.toBe('s-maison-rdc-porte');
    sim.world.players[0].body.x = seuil.x - 0.4;
    run(sim, 1 / SIM_HZ);
    appui(sim);
    expect(dedans(sim)).toBe(false);
  });

  it('KC06: rien de découvert par la prise, l’appui en retard se perd sans refus ni son', () => {
    // Au milieu de la galerie du tunnel: rien d'autre à viser.
    const galerie = PLACE.interiors.find((r) => r.id === 'tunnel')?.at ?? { x: 0, y: 0 };
    const sim = devantLaPile(0, { x: galerie.x + 2.5, y: galerie.y + 25 });
    prise(sim);
    expect(sim.world.players[0].aim).toBeNull();
    expect(appui(sim).filter((e) => e.type === 'refused')).toEqual([]);
  });
});

describe('à l’écran', () => {
  beforeEach(() => {
    installDom();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('KB04: le refus « late » de l’hôte fait clignoter la bulle, une fois, sans avis écrit', () => {
    const sim = devantLaPile(0.4);
    const ecran = machine(sim, 0, heldLot().lot);
    ecran.frames(3);
    prise(sim);
    ecran.frames(1);
    const eteinte = (): boolean =>
      ecran.root.querySelector('.prompt')?.classList.contains('prompt--blink') === true;
    expect([ecran.shows('.prompt'), eteinte()]).toEqual([true, false]);
    const events = appui(sim);
    expect(events).toContainEqual(expect.objectContaining({ type: 'refused', reason: 'late' }));
    ecran.emit(...events);
    ecran.frames(1);
    expect(eteinte()).toBe(true);
    expect(ecran.root.querySelector('.prompt__why')?.textContent ?? '').toBe('');
    ecran.frames(Math.ceil(UI_TUNING.blinkMs / 1000 / FRAME) + 1);
    expect(eteinte()).toBe(false);
  });

  it('GN08: la bulle a disparu (l’autre a pris l’objet): elle repasse éteinte, un instant', () => {
    const galerie = PLACE.interiors.find((r) => r.id === 'tunnel')?.at ?? { x: 0, y: 0 };
    const sim = devantLaPile(0, { x: galerie.x + 2.5, y: galerie.y + 25 });
    const ecran = machine(sim, 0, heldLot().lot);
    ecran.frames(3);
    const mot = (): string => ecran.root.querySelector('.prompt__verb')?.textContent ?? '';
    const eteinte = (): boolean =>
      ecran.root.querySelector('.prompt')?.classList.contains('prompt--blink') === true;
    const avant = mot();
    expect([ecran.shows('.prompt'), avant === '']).toEqual([true, false]);
    prise(sim);
    ecran.frames(1);
    expect(ecran.shows('.prompt')).toBe(false);
    ecran.ui.blink();
    ecran.frames(1);
    expect([ecran.shows('.prompt'), eteinte(), mot()]).toEqual([true, true, avant]);
    ecran.frames(Math.ceil(UI_TUNING.blinkMs / 1000 / FRAME) + 1);
    expect([ecran.shows('.prompt'), eteinte()]).toEqual([false, false]);
  });

  it('un refus « late » de l’autre joueur ne fait rien clignoter ici', () => {
    const sim = devantLaPile(0.4);
    const ecran = machine(sim, 0, heldLot().lot);
    prise(sim);
    ecran.emit({ type: 'refused', player: 1, reason: 'late', target: null });
    ecran.frames(1);
    expect(ecran.root.querySelector('.prompt')?.classList.contains('prompt--blink')).toBe(false);
  });
});
