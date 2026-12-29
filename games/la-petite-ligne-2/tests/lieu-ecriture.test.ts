// Écrire un lieu d'un bloc (`outils/lieu/ecriture.ts`): un renommage refusé, comme sous Windows quand
// un autre programme tient le fichier, ne laisse ni fichier d'essai ni plan sans sa fabrication.
import type * as Fs from 'node:fs';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from '../outils/lieu';
import { enregistrer, fabriquerLieu } from '../outils/lieu/chaine';
import { ecrireTout } from '../outils/lieu/ecriture';
import { entiersDuPaquet } from '../outils/lieu/entiers';
import { creerPlan, dossierGabarit } from '../outils/lieu/source';

/** Refus à venir: `file` finit ainsi, `fois` renommages refusés (Infinity: toujours). */
const refus = vi.hoisted(() => ({ fin: '', fois: 0, vus: [] as string[] }));
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof Fs>();
  const renameSync: typeof fs.renameSync = (de, vers) => {
    refus.vus.push(String(vers));
    if (refus.fois > 0 && refus.fin !== '' && String(vers).endsWith(refus.fin)) {
      refus.fois -= 1;
      throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' });
    }
    fs.renameSync(de, vers);
  };
  return { ...fs, default: { ...fs, renameSync }, renameSync };
});

const BANC = {
  ...{ id: 'banc-essai', type: 'banc-factice', x: 10.5, y: 10.5, rotation: 0 },
  ...{ pourquoi: 'banc factice du test, dans le pré, face au sud', acte: 1 },
};

let paquet: string;
beforeEach(async () => {
  Object.assign(refus, { fin: '', fois: 0, vus: [] });
  paquet = mkdtempSync(path.join(tmpdir(), 'duo-ecriture-'));
  cpSync(dossierGabarit(), dossierGabarit(paquet), { recursive: true });
  const meubles = path.join(paquet, 'donnees', 'commun', 'meubles');
  mkdirSync(meubles, { recursive: true });
  writeFileSync(
    path.join(meubles, 'banc-factice.json'),
    JSON.stringify({ id: 'banc-factice', model: 'bench', size: { w: 2, h: 1 }, solid: true }),
  );
  creerPlan('essai', paquet);
  writeFileSync(path.join(paquet, 'donnees-src/lieux/essai/lot.json'), '{}');
  await fabriquerLieu('essai', { paquet });
});
afterEach(() => {
  rmSync(paquet, { recursive: true, force: true });
});

/** Tous les fichiers du paquet et leur texte. */
function etat(): Record<string, string> {
  return Object.fromEntries(
    readdirSync(paquet, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.join(e.parentPath, e.name))
      .sort()
      .map((file) => [path.relative(paquet, file), readFileSync(file, 'utf8')]),
  );
}

describe('écrire un lieu d’un bloc', () => {
  const poser = (): ReturnType<typeof enregistrer> =>
    enregistrer('essai', [{ op: 'poser', dans: 'dehors', meuble: BANC }], { paquet });

  it('EW05: renommage refusé, où que ce soit: rien n’a changé, et la même pose s’enregistre ensuite', async () => {
    const avant = etat();
    for (const fin of ['dehors/mobilier.json', 'essai/carte.json', 'empreinte.json']) {
      Object.assign(refus, { fin: path.normalize(fin), fois: Infinity });
      await expect(poser(), fin).rejects.toThrow(/écriture refusée \(EPERM\); rien n’a changé/);
      expect(etat(), fin).toEqual(avant);
    }
    refus.fois = 0;
    expect((await poser()).source).toEqual(['dehors/mobilier.json']);
    expect(entiersDuPaquet(paquet).manques).toEqual({});
  });

  it('un fichier tenu un instant: on réessaie, tout s’écrit', async () => {
    Object.assign(refus, { fin: 'carte.json', fois: 3 });
    await poser();
    expect(entiersDuPaquet(paquet).manques).toEqual({});
    expect(Object.keys(etat()).filter((f) => f.endsWith('.essai'))).toEqual([]);
  });

  it('EV05: tout passe par un fichier à côté, le plan d’abord et l’empreinte en dernier', async () => {
    refus.vus = [];
    await poser();
    const noms = refus.vus.map((file) => path.relative(paquet, file).split(path.sep).join('/'));
    expect(noms[0]).toBe('donnees-src/lieux/essai/plan/dehors/mobilier.json');
    expect(noms).toContain('donnees/lieux/essai/carte.json');
    expect(noms.at(-1)).toBe('.atelier/lieux/essai/empreinte.json');
  });

  it('un fichier neuf d’une écriture refusée ne reste pas', () => {
    const [a, b] = [path.join(paquet, 'neuf-a.json'), path.join(paquet, 'neuf-b.json')];
    Object.assign(refus, { fin: 'neuf-b.json', fois: Infinity });
    const avant = etat();
    expect(() => {
      ecrireTout(
        new Map([
          [a, '1'],
          [b, '2'],
        ]),
      );
    }).toThrow(/neuf-b\.json: écriture refusée/);
    expect(etat()).toEqual(avant);
  });

  it('EW06: plan fautif, rien n’est écrit et la commande ne dit pas le contraire', async () => {
    // Le plan change, et la foule du lieu est fautive: la fabrication a une erreur.
    const chemin = path.join(paquet, 'donnees-src/lieux/essai/plan/dehors/mobilier.json');
    writeFileSync(chemin, JSON.stringify({ schema: 1, meubles: [BANC] }));
    writeFileSync(path.join(paquet, 'donnees-src/lieux/essai/foule.json'), '{}');
    const avant = etat();
    const dits = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    let texte: string;
    try {
      expect(await main(['essai'], paquet)).toBe(1);
      texte = dits.mock.calls.map(([dit]) => String(dit)).join('');
    } finally {
      dits.mockRestore();
    }
    expect(texte).toContain('ERREUR');
    expect(texte).not.toMatch(/écrit \(/);
    expect(texte).toContain('changerait (');
    expect(etat()).toEqual(avant);
  });
});
