// Les polices (OFL) et les échantillons de FluidR3_GM (MIT) partent avec leur texte de licence
// (CREDITS.md): chaque ressource du paquet construit a le sien, et aucun texte n'est de trop.
import { join } from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const FONTS = ['caveat', 'dm-sans', 'jost', 'patrick-hand'];

describe('licences du paquet construit', () => {
  it('livre en entier le texte de chaque police et de la banque de sons', async () => {
    const result = await build({
      root: ROOT,
      configFile: join(ROOT, 'vite.config.ts'),
      logLevel: 'silent',
      build: { write: false },
    });
    const assets = (Array.isArray(result) ? result : [result])
      .flatMap((r) => ('output' in r ? r.output : []))
      .flatMap((o) => (o.type === 'asset' ? [o] : []));
    const names = assets.flatMap((a) => a.names);
    const fonts = names.filter((n) => n.endsWith('.woff2'));
    const families = FONTS.filter((f) => fonts.some((n) => n.startsWith(`${f}-`)));
    // Une police neuve dans le paquet doit entrer dans la liste, avec son texte.
    expect(fonts.filter((n) => !families.some((f) => n.startsWith(`${f}-`)))).toEqual([]);
    expect(names.some((n) => n.endsWith('.ogg'))).toBe(true);

    const texts = new Map(
      assets.flatMap((a) =>
        a.names.filter((n) => n.endsWith('.txt')).map((n) => [n, Buffer.from(a.source).toString()]),
      ),
    );
    expect([...texts.keys()].sort()).toEqual(
      ['LICENCE-FluidR3_GM.txt', ...families.map((f) => `OFL-${f}.txt`)].sort(),
    );
    for (const family of families)
      expect(texts.get(`OFL-${family}.txt`)).toContain('SIL OPEN FONT LICENSE');
    const bank = texts.get('LICENCE-FluidR3_GM.txt');
    // La notice est celle de ce jeu, avec ses dossiers à lui (il n'a pas de babil).
    expect(bank).toContain('Deux Tabliers');
    expect(bank).not.toContain('babil');
    expect(bank).toContain('Frank Wen');
    expect(bank).toContain('Permission is hereby granted, free of charge');
  }, 120_000);
});
