// CA-40 (cahier 0.5.4, question 78 du client): le modèle d'Aubrune ne compte un objet qu'à partir de
// l'acte où l'on peut l'atteindre. Devant un verrou, il est atteignable; derrière, il attend.
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SIMS = fileURLToPath(new URL('../../../../docs/jeux/jeu-1/simulations/', import.meta.url));
const hasPython = spawnSync('python3', ['--version']).status === 0;

/** Lit la carte du jeu, puis la même avec un chêne factice posé contre un chêne de la coupe de Basile. */
const PROBE = `
import json, sys
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
import economie_aubrune as eco
actes = (1, 2, 3)
objets = eco.CARTE['objects']
par_id = {o['id']: o for o in objets}
out = {
    'devant': [eco.ouvert(par_id['chene-lisiere-3'], a) for a in actes],
    'verrou': eco.CARTE['locks']['v5']['note'],
    'avant': [eco.compter('chene', a) for a in actes],
}
objets.append(dict(par_id['chene-coupe-1'], id='chene-factice'))
out['apres'] = [eco.compter('chene', a) for a in actes]
print(json.dumps(out))
`;

interface Probe {
  readonly devant: readonly boolean[];
  readonly verrou: string;
  readonly avant: readonly number[];
  readonly apres: readonly number[];
}

describe.skipIf(!hasPython)('CA-40: ce que le modèle compte à chaque acte', () => {
  const probe = JSON.parse(
    hasPython
      ? execFileSync('python3', ['-I', '-c', PROBE, SIMS], { encoding: 'utf8', timeout: 30_000 })
      : '{}',
  ) as Probe;

  it('un chêne devant la barrière de Basile se coupe dès l’acte 1', () => {
    expect(probe.verrou).toContain('(acte 3)');
    expect(probe.devant).toEqual([true, true, true]);
  });

  it('un chêne ajouté derrière elle ne compte qu’à l’acte 3', () => {
    const [un = 0, deux = 0, trois = 0] = probe.avant;
    expect(un).toBeGreaterThan(0);
    expect(probe.apres).toEqual([un, deux, trois + 1]);
  });
});
