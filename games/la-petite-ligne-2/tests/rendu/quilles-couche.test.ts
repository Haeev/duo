// Les quilles à l'écran (`SkittlesLayer`): entre deux boules, la planche est comme au début, la
// boule sur la ligne et le fanion sur la quille annoncée, vu des deux (EU02).
import { MeshBasicMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SkittlesLayer } from '../../src/rendu/quilles/couche';
import type { GameEvent } from '../../src/simulation/noyau/evenements';
import { showSeconds, createSkittlesTable } from '../../src/simulation/quilles/table';
import { gameContent } from '../aides';

function lane() {
  const content = gameContent();
  const place = Object.values(content.places).find((p) => Object.keys(p.games).length > 0);
  const game = Object.values(place?.games ?? {})[0];
  if (place === undefined || game === undefined) throw new Error('aucun jeu de café');
  const table = createSkittlesTable(content, () => 0);
  const layer = new SkittlesLayer(place, null, new MeshBasicMaterial(), false, () => 0);
  const node = (name: string): NonNullable<ReturnType<typeof layer.root.getObjectByName>> => {
    const found = layer.root.getObjectByName(name);
    if (found === undefined) throw new Error(name);
    return found;
  };
  const tell = (event: object): void => {
    table.onEvent(event as GameEvent);
  };
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 0.05) {
      table.frame(0.05);
      layer.update(table);
    }
  };
  tell({
    ...{ type: 'skittles_started', game: game.id, players: [0, 1], slope: 0, help: false },
    ...{ till: 1000, stakes: [100, 100], honor: false },
  });
  const [first, second] = game.scoring.announceable;
  if (first === undefined || second === undefined) throw new Error('rien à annoncer');
  /** Le fanion est au-dessus de cette quille. */
  const flagOn = (id: string): boolean => {
    const index = game.pins.layout.findIndex((pin) => pin.id === id);
    const at = node('fanion')
      .position.clone()
      .sub(node(`quille-${String(index)}`).position);
    return node('fanion').visible && at.setY(0).length() < game.pins.radius + 0.1;
  };
  const roll = (ball: number): void => {
    tell({
      ...{ type: 'skittles_rolled', game: game.id, ball, player: ball % 2, announced: null },
      ...{
        aimTenths: 0,
        spin: 0,
        forceMilli: 700,
        fallenMask: 3,
        points: 2,
        total: 2,
        special: [],
      },
    });
  };
  const seconds = (): number => {
    const show = table.show();
    return show === null || table.model === null ? 0 : showSeconds(table.model, show.roll);
  };
  const standing = game.scoring.announceable.find(
    (id) => game.pins.layout.findIndex((pin) => pin.id === id) > 1,
  );
  if (standing === undefined) throw new Error('aucune quille debout');
  return { table, layer, node, tell, run, first, second, standing, flagOn, roll, seconds };
}

describe('quilles à l’écran, d’une boule à l’autre', () => {
  it('EU02: le fanion de la quille annoncée se voit aussi après la première boule', () => {
    const l = lane();
    l.tell({ type: 'skittles_announced', player: 1, pin: l.first });
    l.run(0.1);
    expect(l.flagOn(l.first), 'première boule').toBe(true);
    const line = l.node('boule').position.clone();

    l.roll(0);
    l.run(0.5);
    expect(l.node('fanion').visible, 'rangé pendant que la boule roule').toBe(false);
    expect(l.node('boule').position.distanceTo(line)).toBeGreaterThan(0.2);

    l.run(l.seconds() + 0.2);
    expect(l.table.ready()).toBe(true);
    expect(l.node('fanion').visible, 'rien d’annoncé encore').toBe(false);
    l.tell({ type: 'skittles_announced', player: 0, pin: l.second });
    l.run(0.1);
    expect(l.flagOn(l.second), 'deuxième boule').toBe(true);
    expect(l.node('boule').visible, 'la boule attend sur la ligne').toBe(true);
    expect(l.node('boule').position.distanceTo(line)).toBeLessThan(0.01);
    const up = new Vector3(0, 1, 0);
    for (let i = 0; i < 9; i++)
      expect(up.clone().applyQuaternion(l.node(`quille-${String(i)}`).quaternion).y).toBeCloseTo(1);
  });

  it('EX02: annoncée pendant que la boule roule, la quille debout porte déjà son fanion', () => {
    const l = lane();
    // Les deux premières quilles tombent (`fallenMask` 3): `second` peut en être; on en prend une debout.
    const standing = l.standing;
    l.roll(0);
    l.run(0.3);
    l.tell({ type: 'skittles_announced', player: 0, pin: standing });
    l.run(0.1);
    expect(l.table.ready()).toBe(false);
    expect(l.flagOn(standing)).toBe(true);
  });

  it('EX05: à la pause, la boule arrêtée ne tourne pas sur place', () => {
    const l = lane();
    l.roll(0);
    l.run(0.5);
    const ball = l.node('boule');
    const [turn, place] = [ball.quaternion.clone(), ball.position.clone()];
    // Le temps de la partie est arrêté; les images, elles, continuent.
    for (let i = 0; i < 10; i++) l.layer.update(l.table);
    expect(ball.position.distanceTo(place)).toBe(0);
    expect(ball.quaternion.angleTo(turn)).toBeLessThan(1e-6);
    l.run(0.1);
    expect(ball.quaternion.angleTo(turn), 'elle repart en roulant').toBeGreaterThan(0.01);
  });

  it('partie finie: le fanion se range, la boule reste à sa place', () => {
    const l = lane();
    l.roll(0);
    l.run(l.seconds() + 0.2);
    l.tell({ type: 'skittles_announced', player: 0, pin: l.second });
    l.tell({ type: 'skittles_ended', game: 'x', players: [0, 1] });
    l.run(1);
    expect(l.node('fanion').visible).toBe(false);
    expect(l.node('boule').visible).toBe(true);
  });
});
