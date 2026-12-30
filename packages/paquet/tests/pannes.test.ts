// Une panne du disque pendant la lecture d'un paquet ne dit rien du paquet (IT01, IU01).
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import yauzl from 'yauzl';
import { readPackageList, verifyPackage } from '../src/verify.ts';

const file = async (): Promise<string> => {
  const name = path.join(await mkdtemp(path.join(os.tmpdir(), 'duo-paquet-')), 'jeu.duogame');
  await writeFile(name, 'pas un zip');
  return name;
};
const refuse = (code: string): void => {
  vi.spyOn(yauzl, 'openPromise').mockRejectedValue(Object.assign(new Error(code), { code }));
};

describe('panne ou paquet mal formé', () => {
  for (const code of ['ENOSPC', 'EBUSY', 'EPERM', 'EIO'])
    it(`${code} à l’ouverture: c’est le système, et son code est rendu`, async () => {
      refuse(code);
      expect(await verifyPackage(await file(), { trustedKeys: [] })).toMatchObject({
        ok: false,
        problem: 'io',
        code,
      });
      expect(await readPackageList(await file(), [])).toMatchObject({ problem: 'io', code });
      vi.restoreAllMocks();
    });

  it('mal formé, absent, ou erreur interne de Node: toujours illisible', async () => {
    expect(await verifyPackage(await file(), { trustedKeys: [] })).toMatchObject({
      problem: 'unreadable',
    });
    expect(await verifyPackage('/absent.duogame', { trustedKeys: [] })).toMatchObject({
      problem: 'unreadable',
    });
    refuse('ERR_STREAM_PREMATURE_CLOSE');
    expect(await verifyPackage(await file(), { trustedKeys: [] })).toMatchObject({
      problem: 'unreadable',
    });
    vi.restoreAllMocks();
  });
});
