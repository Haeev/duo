// Le relevé que lit la mesure de densité (`dessiner_plan.py`, section 13) est celui du jeu d'aujourd'hui:
// une vitrine changée, une chaise déplacée, et il faut le refaire (`pnpm densite:vivante`), puis relancer
// `dessiner_plan.py --prototype`: les tableaux de plan.md disent de quel relevé ils viennent.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { releverVivant, type Vivant } from '../outils/densite-vivante';

const PLAN = path.join(import.meta.dirname, '../../../docs/jeux/jeu-1/refonte/hautefonte/plan');
const RELEVE = path.join(PLAN, 'vivant-densite.json');
const lire = (): string => (existsSync(RELEVE) ? readFileSync(RELEVE, 'utf8') : '');
const avant = lire();

const compte = (texte: string): string => {
  if (texte === '') return 'rien';
  const { vitrines, clients } = JSON.parse(texte) as Vivant;
  const assis = Object.entries(clients).map(
    ([minute, liste]) => `${String(liste.length)} à ${String(Number(minute) / 60)} h`,
  );
  return `${String(vitrines.length)} vitrines, clients assis: ${assis.join(', ')}`;
};

it('vitrines vues et clients en terrasse: le relevé versionné est à jour', async () => {
  const vivant = await releverVivant();
  // Un relevé qui s'effondre est une panne, pas une ville qui change.
  expect(vivant.vitrines.length).toBeGreaterThan(400);
  expect(vivant.clients['735']?.length).toBeGreaterThanOrEqual(10);
  expect(vivant.clients['735']?.length).toBeGreaterThan(vivant.clients['495']?.length ?? 0);
  // Personne ne tient vitrine dans la cour de la loge.
  const cour = vivant.vitrines.filter((w) => w.x > 63 && w.x < 75 && w.y > 343 && w.y < 404);
  expect(cour.map((w) => w.id)).toEqual([]);
  const apres = `${JSON.stringify(vivant, null, 1)}\n`;
  if (apres !== avant)
    process.stdout.write(
      `densité vivante, avant: ${compte(avant)}\ndensité vivante, après: ${compte(apres)}\n` +
        'Relancer « python3 -I dessiner_plan.py --prototype »: les tableaux de plan.md sont périmés.\n',
    );
  await expect(apres).toMatchFileSnapshot(RELEVE);
});

it('les tableaux de densité de plan.md viennent de ce relevé', () => {
  const empreinte = createHash('sha1').update(avant).digest('hex').slice(0, 12);
  expect(readFileSync(path.join(PLAN, 'plan.md'), 'utf8')).toContain(`Empreinte \`${empreinte}\``);
});
