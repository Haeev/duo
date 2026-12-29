// C19: le score cumulé, au salon, après deux séances jouées par deux plateformes complètes.
import { SimNetwork } from '@duo/liaison/sim';
import { expect, it } from 'vitest';
import { SCORE_RULES } from '../../src/main/data/score';
import {
  backToSalon,
  bootMachine,
  openSalon,
  play,
  shutdown,
  tempDir,
  together,
  until,
} from './aides-plateforme';

it('C19: deux séances donnent un score cumulé, le même chez les deux', async () => {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'), {
    deps: { scoreRules: { ...SCORE_RULES, minSessionMs: 0 } },
  });
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
    deps: { scoreRules: { ...SCORE_RULES, minSessionMs: 0 } },
  });
  await together(net, a, b);
  await openSalon(net, a, b);
  for (const days of ['2', '3']) {
    await play(net, a, b);
    a.game.stats = [
      { label: 'Jours vécus', value: days },
      { label: 'Plus belle prise', value: '3,2 kg' },
    ];
    await backToSalon(net, a, b);
    for (const machine of [a, b]) await machine.platform.handleIntent('end:dismiss', null);
  }
  // Le résumé du jeu complète l'entrée juste après la fin, puis le salon relit le disque.
  await until(net, 'cumul à jour', () =>
    [a, b].every((machine) => machine.state().salon?.total?.stats[0]?.value === 5),
  );
  for (const machine of [a, b]) {
    const salon = machine.state().salon as { total?: unknown } | null;
    expect(salon?.total).toMatchObject({
      sessions: 2,
      ignored: 0,
      stats: [{ label: 'Jours vécus', value: 5 }],
    });
    expect(machine.state().salon?.saveProgress).toBe(0.25);
  }
  await shutdown(net, a);
  await shutdown(net, b);
});
