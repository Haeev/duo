// Deux versions du même jeu ne se jouent pas ensemble (VL02, VL06; ADR 0006): chacun le lit, personne
// n'a dit « C'est parti » à sa place, et le départ se refuse en dernier recours.
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, expect, it, vi } from 'vitest';
import {
  GAME_ID,
  bootMachine,
  gameEntry,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});

async function pair(
  mine: string,
  theirs: string,
): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'), { version: mine });
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), { version: theirs });
  running = { net, machines: [a, b] };
  await together(net, a, b);
  return { net, a, b };
}

/** Camille ouvre et se dit prête; Sacha rejoint. */
async function meet(net: SimNetwork, a: Machine, b: Machine): Promise<void> {
  await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
  await until(net, 'invitation', () => b.state().invitation !== null);
  await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
  await a.platform.handleIntent('salon:ready', { ready: true });
  await b.platform.handleIntent('salon:join', null);
  await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
}

const seen = (machine: Machine) => {
  const salon = machine.state().salon;
  return [salon?.versionGap, salon?.selfReady, salon?.peerReady, salon?.countdownEndsAt];
};

for (const [mine, theirs, here, there] of [
  ['1.1.0', '1.0.0', 'peer-older', 'self-older'],
  ['1.0.0', '1.1.0', 'self-older', 'peer-older'],
] as const)
  it(`hôte en ${mine}, invité en ${theirs}: les deux le lisent, et rien ne part`, async () => {
    const { net, a, b } = await pair(mine, theirs);
    await meet(net, a, b);
    await settle(net, 8000);
    expect(seen(a)).toEqual([
      { kind: here, peerVersion: theirs, selfVersion: mine },
      false,
      false,
      null,
    ]);
    expect(seen(b)).toEqual([
      { kind: there, peerVersion: mine, selfVersion: theirs },
      false,
      false,
      null,
    ]);
    for (const machine of [a, b]) {
      expect(await machine.platform.handleIntent('salon:ready', { ready: true })).toMatchObject({
        ok: false,
      });
      // Aucun départ, même refusé ensuite par la barrière finale.
      expect([machine.state().match, machine.state().notice]).toEqual([null, null]);
      expect(machine.state().toasts.map(({ kind }) => kind)).not.toContain('asked-wait');
    }
  });

it('l’hôte se met à jour, salon ouvert: il ne se referme pas, et l’écart se lit aussitôt', async () => {
  const { net, a, b } = await pair('1.0.0', '1.0.0');
  await meet(net, a, b);
  await a.platform.setGames([gameEntry('1.1.0')]);
  await until(net, 'écart', () => b.state().salon?.versionGap?.kind === 'self-older');
  expect(a.state().salon).toMatchObject({ peerSeat: 'joined', versionGap: { kind: 'peer-older' } });
  await b.platform.setGames([gameEntry('1.1.0')]);
  await until(net, 'plus d’écart', () =>
    [a, b].every((machine) => machine.state().salon?.versionGap === null),
  );
  await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
  for (const machine of [a, b])
    expect(await machine.platform.handleIntent('salon:ready', { ready: true })).toEqual({
      ok: true,
    });
  await until(net, 'partie', () => a.state().match !== null);
});

it('version changée pendant le décompte: il s’arrête', async () => {
  const { net, a, b } = await pair('1.0.0', '1.0.0');
  await meet(net, a, b);
  await until(net, 'décompte', () => (b.state().salon?.countdownEndsAt ?? null) !== null);
  await b.platform.setGames([gameEntry('1.1.0')]);
  await settle(net, 8000);
  for (const machine of [a, b]) {
    expect([machine.state().match, machine.state().notice]).toEqual([null, null]);
    expect(machine.state().salon?.countdownEndsAt).toBeNull();
  }
});

for (const late of ['a', 'b'] as const)
  it(`barrière finale, version changée au dernier instant chez ${late === 'a' ? 'l’hôte' : 'l’invité'}: refusée et dite aux deux`, async () => {
    const duo = await pair('1.0.0', '1.0.0');
    const { net, a, b } = duo;
    await meet(net, a, b);
    await until(net, 'décompte', () => (a.state().salon?.countdownEndsAt ?? null) !== null);
    // Le pire des croisements: l'annonce part, et personne n'a le temps de retirer son « prêt ».
    for (const { platform } of [a, b])
      vi.spyOn(platform as unknown as { withdrawReady(): void }, 'withdrawReady').mockReturnValue();
    const left = (a.state().salon?.countdownEndsAt ?? 0) - net.clock.now();
    net.clock.advance(Math.max(0, left - 1));
    expect([a.state().match, b.state().match]).toEqual([null, null]);
    const machine = duo[late];
    // Comme `setGames`: la bibliothèque change, et l'autre l'apprend.
    const { games } = machine.platform as unknown as { games: Map<string, unknown> };
    games.set(GAME_ID, gameEntry('1.1.0'));
    machine.liaison.setGames([{ id: GAME_ID, version: '1.1.0' }]);
    await until(net, 'dit aux deux', () => [a, b].every((one) => one.state().notice !== null));
    for (const one of [a, b])
      expect(one.state().notice, one.name).toMatchObject({ kind: 'versions-differ' });
    await until(net, 'fin chez les deux', () => [a, b].every((one) => one.state().match === null));
    await settle(net, 500);
    for (const one of [a, b]) expect(await one.history.all(GAME_ID)).toEqual([]);
    expect(machine.game.init).toBeNull();
    expect(a.state().salon?.peerSeat).toBe('joined');
  });
