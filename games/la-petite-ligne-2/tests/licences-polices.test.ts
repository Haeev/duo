// Licence OFL des polices: chaque police livrée part avec le texte de sa licence (`CREDITS.md`).
// Vraie fabrication, avec la configuration du jeu.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');

describe('licences des polices', () => {
  it('sont livrées dans le paquet construit, une par famille', async () => {
    const result = await build({
      root: ROOT,
      configFile: join(ROOT, 'vite.config.ts'),
      logLevel: 'silent',
      build: { write: false },
    });
    const assets = (Array.isArray(result) ? result : [result])
      .flatMap((r) => ('output' in r ? r.output : []))
      .flatMap((o) => (o.type === 'asset' ? [o] : []));
    const fonts = assets.flatMap((o) => o.names.filter((name) => name.endsWith('.woff2')));
    const licences = assets.filter((o) => o.names.some((name) => /^OFL-.*\.txt$/.test(name)));
    expect(fonts.length).toBeGreaterThan(0);
    const families = licences.flatMap((o) =>
      o.names.map((name) => name.slice('OFL-'.length, -'.txt'.length)),
    );
    for (const font of fonts)
      expect(
        families.some((family) => font.startsWith(`${family}-`)),
        font,
      ).toBe(true);
    for (const { source, names } of licences) {
      const text = Buffer.from(source).toString();
      expect(text, names[0]).toMatch(/^Copyright /);
      expect(text, names[0]).toContain('SIL OPEN FONT LICENSE Version 1.1');
    }
  }, 60_000);

  it('sont à côté de chaque police du jeu', () => {
    const files = readdirSync(join(ROOT, 'src/interface/polices'));
    const families = files.filter((f) => f.startsWith('OFL-')).map((f) => f.slice(4, -4));
    for (const font of files.filter((f) => f.endsWith('.woff2')))
      expect(
        families.some((family) => font.startsWith(`${family}-`)),
        font,
      ).toBe(true);
  });
});
