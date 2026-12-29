// Pendant un geste du service, le joueur est face au meuble: ni au coin, ni de biais, ni trop loin.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { standFacing } from '../src/simulation/service/approche';
import { serviceOf } from '../src/simulation/service/lecture';
import { SERVICE } from '../src/simulation/service/reglages';
import { openHautefonte } from './aides-hautefonte';
import { act, wait } from './aides-l3';
import { brasserieAt, takeAprons } from './aides-midi';
import { gapTo, objectAt } from './robots-service';
import { standAt } from './aides-service';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

const { gap, inset } = SERVICE.stand;

describe('la place face au meuble', () => {
  const free = (): boolean => true;
  it('au coin, la plus proche des deux; là où des chaises la prennent, l’autre', () => {
    const long = { x: 1 - inset, y: -0.5 - gap, facing: Math.PI / 2 };
    const short = { x: 1 + gap, y: -0.5 + inset, facing: Math.PI };
    const from = { x: 1.3, y: -1 };
    expect(standFacing(from, 0, 0, 2, 1, free)).toEqual(long);
    expect(standFacing(from, 0, 0, 2, 1, (x) => x > 1)).toEqual(short);
    expect(standFacing(from, 0, 0, 2, 1, () => false)).toBeNull();
  });
  it('devant un côté, on ne fait que s’en approcher', () => {
    expect(standFacing({ x: -1.6, y: 0.1 }, 0, 0, 2, 1, free)).toEqual({
      x: -1 - gap,
      y: 0.1,
      facing: 0,
    });
  });
});

describe('en service', () => {
  it.each([
    ['débarrasser', 'table', 'clear'],
    ['dresser', 'table', 'set'],
    ['noter', 'table', 'order'],
    ['laver', 'sink', 'wash'],
  ] as const)(
    '%s depuis le coin du meuble finit face à lui, la main à portée',
    (_name, at, kind) => {
      const sim = brasserieAt(content, 720);
      takeAprons(sim);
      const found = serviceOf(sim);
      if (found === null) throw new Error('aucun service');
      const { state, def } = found as unknown as {
        state: NonNullable<(typeof sim.world.places)[string]['service']>;
        def: typeof found.def;
      };
      const table = def.room.tables[0];
      if (table === undefined) throw new Error('aucune table');
      const id = at === 'sink' ? def.room.sink : table.table;
      const player = at === 'sink' ? 1 : 0;
      const first = state.tables[0];
      const [client] = state.clients;
      if (first === undefined || client === undefined) throw new Error('service vide');
      if (kind === 'clear') first.state = 'dirty';
      else if (kind === 'set') first.state = 'bare';
      else if (kind === 'wash') state.plates.dirty = 3;
      else {
        first.state = 'taken';
        Object.assign(client, { state: 'calling', table: 1, since: sim.world.tick });
        client.until = sim.world.tick + 1500;
      }
      const target = objectAt(sim, id);
      const { body } = sim.world.players[player];
      standAt(sim, player, id);
      // Au coin: hors du meuble sur les deux axes.
      body.x = target.x + target.w / 2 + 0.45;
      body.y = target.y + target.h / 2 + 0.45;
      body.facing = Math.atan2(-1, -1);
      act(sim, player, { type: 'act' });
      expect(state.work[player]).toMatchObject({ kind, target: id });
      wait(sim, 0.6);
      expect(state.work[player]?.kind).toBe(kind);
      expect(gapTo(target, body.x, body.y)).toBeLessThan(0.4);
      // De face: le regard est perpendiculaire à un bord, et tombe dans le meuble.
      expect(Math.abs(Math.sin(2 * body.facing))).toBeLessThan(0.01);
      const x = body.x + Math.cos(body.facing) * 0.6;
      const y = body.y + Math.sin(body.facing) * 0.6;
      expect(gapTo(target, x, y)).toBe(0);
    },
    20_000,
  );
});
