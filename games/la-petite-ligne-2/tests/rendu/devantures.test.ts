// Vitrines garnies (`rendu/lieu/devantures.ts`): un genre de commerce est un fichier de données; un
// genre factice ajouté par le test se déclare dans un plan, se place sur la façade et se peint, sans
// autre changement. Sans déclaration, la rue se garnit seule, la même chez les deux joueurs.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { MapDef } from '../../src/donnees/schemas/lieu';
import {
  assignShops,
  atlasRows,
  ENTRY_CODE,
  packBays,
  readShopKinds,
  SHOP_KINDS,
  SHOP_LIMITS,
  shopCellAt,
  type ShopFace,
  shopHints,
} from '../../src/rendu/lieu/devantures';
import { paintShop } from '../../src/rendu/lieu/devantures-peintes';
import {
  CITY_SETTINGS,
  FACADE_ORDER,
  FACADE_ROW_COUNT,
  FACADE_ROWS,
} from '../../src/rendu/lieu/reglages-immeubles';
import { cityShape } from '../../src/rendu/lieu/immeubles-ville';
import { fautesImmeuble, formeVille, genresDeCommerce } from '../../outils/lieu/immeubles';
import { stripComments } from '../../outils/nouveau';

const GABARIT = path.join(import.meta.dirname, '../../donnees-src/_gabarits/devanture.jsonc');
const factice = JSON.parse(stripComments(readFileSync(GABARIT, 'utf8'))) as { id: string };
const avec = readShopKinds({
  ...Object.fromEntries(SHOP_KINDS.map((k) => [k.id, k])),
  factice,
});

/** Une rue de 56 m: quatre lots de quatre travées, façade au sud. */
const face: ShopFace = {
  x: 0,
  y: 20,
  ux: 1,
  uy: 0,
  nx: 0,
  ny: 1,
  lots: Array.from({ length: 4 }, () => ({ bays: 4, bay: 3.5 })),
  door: 30,
};

/** Un contexte de dessin qui note ce qu'on lui demande (pas de canevas dans Node). */
function recorder(): { ctx: CanvasRenderingContext2D; fills: Set<string>; strokes: () => number } {
  const fills = new Set<string>();
  let strokes = 0;
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get: (own, key) =>
      key === 'stroke'
        ? () => {
            strokes++;
          }
        : (own[String(key)] ?? (() => undefined)),
    set: (own, key, value) => {
      own[String(key)] = value;
      if (key === 'fillStyle') fills.add(String(value));
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, fills, strokes: () => strokes };
}

describe('devantures: les genres', () => {
  it('quatorze genres livrés, tous peints, chacun à ses couleurs; les outils voient les mêmes', () => {
    expect(SHOP_KINDS.length).toBeGreaterThanOrEqual(14);
    for (const id of ['boulangerie', 'journaux', 'lampisterie', 'tabac'])
      expect(SHOP_KINDS.map((k) => k.id)).toContain(id);
    expect(SHOP_KINDS.map((k) => k.id)).toEqual(genresDeCommerce());
    for (const kind of SHOP_KINDS) {
      const paint = recorder();
      const mask = recorder();
      paintShop(paint.ctx, mask.ctx, kind, 3.6, CITY_SETTINGS.groundFloor);
      for (const shelf of kind.etageres)
        for (const color of shelf.couleurs.slice(0, shelf.nombre))
          expect(paint.fills.has(color), `${kind.id} ${color}`).toBe(true);
      // Le masque allume le dedans et l'enseigne, rien d'autre que du blanc et du noir.
      expect([...mask.fills].every((c) => c === '#fff' || c === '#000')).toBe(true);
      expect(mask.strokes()).toBeGreaterThan(3);
    }
    expect(new Set(SHOP_KINDS.map((k) => k.couleurs.bois)).size).toBe(SHOP_KINDS.length);
  });

  it('une case par genre, hors des rangées des façades; un fichier fautif est refusé avec son nom', () => {
    const cells = avec.map((_, i) => shopCellAt(i));
    expect(new Set(cells.map((c) => `${String(c.column)},${String(c.row)}`)).size).toBe(
      avec.length,
    );
    for (const { column, row } of cells) {
      expect(column).toBeLessThan(FACADE_ORDER.length);
      expect(row === FACADE_ROWS.shop || row >= FACADE_ROW_COUNT).toBe(true);
      expect(row).toBeLessThan(atlasRows(avec.length));
    }
    expect(() => readShopKinds({ 'x.json': { ...factice, etageres: [] } })).toThrow(/x\.json/);
  });
});

describe('devantures: le gabarit', () => {
  it('un genre factice, déclaré au plan, passe la chaîne, se pose sur la façade et se peint', () => {
    const gabarit = {
      base: 'immeuble',
      niveaux: 4,
      corniche: 14,
      commerces: [factice.id, 'librairie'],
    };
    expect(fautesImmeuble(gabarit).join()).toMatch(/genre inconnu « exemple-devanture »/);
    expect(fautesImmeuble(gabarit, () => avec.map((k) => k.id))).toEqual([]);
    expect(fautesImmeuble({ ...gabarit, commerces: ['librairie'], rdc: 'gare' }).join()).toMatch(
      /commerces/,
    );
    expect(formeVille({ ...gabarit, commerces: ['librairie'] })?.forme.shops).toEqual([
      'librairie',
    ]);
    const code = avec.findIndex((k) => k.id === factice.id) + 1;
    const codes = assignShops(face, gabarit.commerces, [], avec).flat();
    expect(code).toBeGreaterThan(0);
    expect(codes).toContain(code);
    expect(new Set(codes).size).toBe(3);
    // Sans déclaration, il entre aussi dans le tirage.
    const long = { ...face, lots: Array.from({ length: 20 }, () => ({ bays: 4, bay: 3.5 })) };
    expect(assignShops(long, [], [], avec).flat()).toContain(code);
    const paint = recorder();
    const kind = avec[code - 1];
    if (kind === undefined) throw new Error('genre absent');
    paintShop(paint.ctx, recorder().ctx, kind, 3.6, CITY_SETTINGS.groundFloor);
    expect(paint.fills.has('#C9713C')).toBe(true);
  });

  it('le mobilier du trottoir dit le commerce: une terrasse fait un café, un étal sans chaise non', () => {
    const at = (type: string, x: number, y: number, id: string): unknown => ({
      id,
      type,
      x,
      y,
      rotation: 0,
    });
    const objects = [
      at('table-a-manger', 5, 24, 't'),
      at('chaise', 5, 23, 'c'),
      at('table-a-manger', 45, 24, 'etal'),
      at('caisse-de-legumes', 19, 20.5, 'k'),
      at('caisse-de-legumes', 22, 20.5, 'k2'),
    ] as MapDef['objects'];
    const hints = shopHints({ objects });
    expect(hints.map((h) => h.kind).sort()).toEqual(['cafe', 'primeurs', 'primeurs']);
    const codes = assignShops(face, [], hints).flat();
    const code = (id: string): number => SHOP_KINDS.findIndex((k) => k.id === id) + 1;
    expect(codes[1]).toBe(code('cafe'));
    // Deux cagettes côte à côte: un seul magasin.
    expect(codes.slice(4, 8).filter((c) => c === code('primeurs')).length).toBe(1);
  });
});

describe('devantures: la rue', () => {
  it('même résultat à chaque calcul, la porte à sa place, jamais deux voisines pareilles', () => {
    const codes = assignShops(face).flat();
    expect(assignShops(face).flat()).toEqual(codes);
    expect(codes[8]).toBe(ENTRY_CODE);
    codes.forEach((code, i) => {
      if (code === ENTRY_CODE) return;
      for (let d = 1; d <= 4; d++) expect(codes[i + d]).not.toBe(code);
    });
    expect(codes.filter((c) => c !== ENTRY_CODE).length).toBeGreaterThanOrEqual(10);
  });

  it('un immeuble de commerces porte un code par travée, exact dans un flottant; un édifice, aucun', () => {
    const rect = { x: 0, y: 0, w: 48, h: 12 };
    const form = { levels: 4, cornice: 13.8, roof: 'zinc' as const, facades: ['brique' as const] };
    const shape = cityShape('ilot', rect, { x: 20, y: 12 }, form);
    for (const quad of shape.facades ?? []) {
      const length = Math.hypot(quad.x1 - quad.x0, quad.z1 - quad.z0);
      expect(quad.bays?.length).toBe(Math.round(length / quad.bay));
      expect(quad.bays?.length).toBeLessThanOrEqual(SHOP_LIMITS.bays);
      const packed = packBays(quad.bays ?? []);
      expect(Math.fround(packed)).toBe(packed);
      quad.bays?.forEach((code, i) => {
        expect((packed >> (4 * i)) & 15).toBe(code);
      });
    }
    const siege = cityShape('siege', rect, null, { ...form, ground: 'edifice' });
    expect(siege.facades?.every((q) => q.bays === undefined)).toBe(true);
  });
});
