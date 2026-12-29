// Licence de la banque FluidR3_GM (audit d'Aubrune, C75): ses échantillons s'entendent dans le
// babil, les musiques et les jingles, son texte doit donc partir avec le jeu.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const LICENCE = 'assets/commun/son/LICENCE-FluidR3_GM.txt';

describe('licence de la banque de sons', () => {
  it('est livrée en entier dans le paquet construit, avec les sons', async () => {
    const result = await build({
      root: ROOT,
      configFile: false,
      logLevel: 'silent',
      base: './',
      build: {
        write: false,
        assetsInlineLimit: 0,
        copyPublicDir: false,
        rolldownOptions: { input: join(ROOT, 'src/audio/index.ts') },
      },
    });
    const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) =>
      'output' in r ? r.output : [],
    );
    const texts = outputs.flatMap((o) =>
      o.type === 'asset' && o.names.includes('LICENCE-FluidR3_GM.txt')
        ? [Buffer.from(o.source).toString()]
        : [],
    );
    expect(texts).toHaveLength(1);
    expect(texts[0]).toContain('Copyright (c) 2000-2002, 2008 Frank Wen');
    expect(texts[0]).toContain('Permission is hereby granted, free of charge');
    expect(texts[0]).toContain('THE SOFTWARE IS PROVIDED "AS IS"');
  });

  it('est nommée par CREDITS.md pour chaque dossier de sons du jeu', () => {
    const rows = readFileSync(join(ROOT, '../../CREDITS.md'), 'utf8')
      .split('\n')
      .filter((l) => l.includes('FluidR3_GM') && l.includes('games/la-petite-ligne-2/assets/'));
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row).toContain(`games/la-petite-ligne-2/${LICENCE}`);
  });
});
