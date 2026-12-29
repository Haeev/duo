// HW09: la couleur suit le personnage, pas la place du soir.
import { readFileSync } from 'node:fs';
import { createMemoryStore, startLocalDuo } from '@duo/sdk-dev';
import { describe, expect, it, vi } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import { characterColors, membersOf } from '../src/rendu/couleurs-joueurs';
import { createSession } from '../src/session';
import { gameContent } from './aides';

const content = gameContent();
const STILL = { seq: 1, moveX: 0, moveY: 0, run: false, act: false };

const mac = { id: 'mac', colorHex: '#111111' };
const pc = { id: 'pc', colorHex: '#222222' };

describe('couleurs des personnages', () => {
  it('rôles échangés: chacun garde la sienne', () => {
    const colors = characterColors(() => ['mac', 'pc'], pc, mac);
    expect([colors[0], colors[1]]).toEqual(['#111111', '#222222']);
  });

  it('état reçu après l’ouverture: relu, l’ordre des places en attendant', () => {
    let members: readonly [string, string] | null = null;
    const colors = characterColors(() => members, pc, mac);
    expect(colors[0]).toBe('#222222');
    members = ['mac', 'pc'];
    expect(colors[0]).toBe('#111111');
  });

  it('personnage d’un absent: la couleur de la place', () => {
    const colors = characterColors(() => ['mac', 'ancien'], mac, pc);
    expect([colors[0], colors[1]]).toEqual(['#111111', '#222222']);
  });
});

describe('branchement: l’invité d’hier héberge ce soir', () => {
  it('vraie partie reprise: les deux écrans donnent à chacun sa couleur', async () => {
    const store = createMemoryStore();
    const evening = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    const first = createSession({ duo: evening.hostGame, content });
    const world = first.view.world();
    if (world === null) throw new Error('monde absent');
    // Hier, l'invité de ce soir hébergeait: il est le personnage 0.
    const players = world.players as unknown as { member: string }[];
    for (const [index, id] of [
      evening.guestGame.localPlayer.id,
      evening.hostGame.localPlayer.id,
    ].entries()) {
      const player = players[index];
      if (player !== undefined) player.member = id;
    }
    expect(await first.saveNow()).toBe('ok');
    first.dispose();
    evening.dispose();

    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    try {
      const host = createSession({ duo: duo.hostGame, content });
      const guest = createSession({ duo: duo.guestGame, content });
      const views = [
        { view: host.view, game: duo.hostGame },
        { view: guest.view, game: duo.guestGame },
      ].map(({ view, game }) => ({
        view,
        // Avant que l'état n'arrive chez l'invité, comme dans `main.ts`.
        colors: characterColors(membersOf(view), game.host, game.guest),
      }));
      await duo.start();
      await vi.waitFor(() => {
        host.step(STILL);
        guest.step(STILL);
        expect(guest.view.world()).not.toBeNull();
      });
      const { colorHex: hostColor } = duo.hostGame.host;
      const { colorHex: guestColor } = duo.hostGame.guest;
      expect(hostColor).not.toBe(guestColor);
      for (const { colors } of views)
        expect([colors[0], colors[1]]).toEqual([guestColor, hostColor]);
      host.dispose();
      guest.dispose();
    } finally {
      duo.dispose();
    }
  });

  it('le jeu donne ces couleurs au rendu, à l’interface et au plan de repli', () => {
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(main).toMatch(/const colors = characterColors\(\s*membersOf\(session\.view\),/);
    expect(main.match(/playerColors: colors,/g)).toHaveLength(2);
    expect(main.match(/, shown, colors\)/g)).toHaveLength(2);
    expect(main).not.toMatch(/\[duo\.host\.colorHex/);
  });
});
