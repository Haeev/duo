// Un meuble réservé au lot d'un autre lieu est refusé par le contrôle du lieu et par l'Atelier: le jeu
// livré, où ce lieu est fermé, ne chargerait pas celui qui le cite.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readLots } from '../outils/lots-lieux';
import { appliquerOperations } from '../outils/lieu/operations';
import { fautesReserves } from '../outils/lieu/reserves';
import { ErreurPlan, type PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import { validerPlan } from '../outils/lieu/valider';

const plan = lirePlan(dossierPlan('aubrune'));
const ctx = chargerContexte('aubrune');
function fautes(run: () => unknown): readonly string[] {
  try {
    run();
  } catch (error) {
    if (error instanceof ErreurPlan) return error.fautes;
    throw error;
  }
  return [];
}
function avec(type: string, ou: string): PlanSource {
  const src = structuredClone(plan);
  const liste = ou === 'dehors' ? src.mobilier.meubles : src.interieurs[ou]?.meubles;
  const [meuble] = liste ?? [];
  if (meuble === undefined) throw new Error(`${ou}: aucun meuble`);
  Object.assign(meuble, { type });
  return src;
}

describe('meubles réservés à un autre lieu', () => {
  it('le plan livré n’en cite aucun', () => {
    expect(
      fautes(() => {
        validerPlan(plan, ctx);
      }),
    ).toEqual([]);
  });

  it.each(['dehors', 'cafe'])('%s: refusé, meuble, fichier et lot nommés', (ou) => {
    const dites = fautes(() => {
      validerPlan(avec('bidon-d-huile', ou), ctx);
    });
    expect(dites).toContainEqual(
      expect.stringMatching(/« bidon-d-huile » est réservé au lot de hautefonte/),
    );
    expect(dites.join()).toContain(ou === 'dehors' ? 'mobilier.json' : `${ou}.json`);
  });

  it('la nature aussi: un arbre, et le meuble posé pour une ressource; une essence n’est pas un meuble', () => {
    const [arbre] = plan.nature.arbres;
    const [ressource] = plan.nature.ressources;
    if (arbre === undefined || ressource === undefined) throw new Error('nature vide');
    const dites = (nature: Partial<PlanSource['nature']>): string =>
      fautesReserves({ ...plan, nature: { ...plan.nature, ...nature } }).join();
    const type = 'bidon-d-huile';
    expect(dites({ arbres: [{ ...arbre, type }] })).toMatch(
      /nature\.json: « .* »: « bidon-d-huile »/,
    );
    const { type_ressource } = plan.nature;
    expect(dites({ type_ressource: { ...type_ressource, [ressource.nature]: type } })).toContain(
      'nature.json: « bidon-d-huile » est réservé',
    );
    const [vegetation] = plan.nature.vegetation;
    if (vegetation === undefined) throw new Error('aucune végétation');
    expect(dites({ vegetation: [{ ...vegetation, modeles: [type] }] })).toBe('');
  });

  it.each([
    ['de départ', { furnished: [{ prop: 'lampe', x: 1, y: 1, rotation: 0 }] }],
    ['en réserve', { stock: { lampe: 1 } }],
  ])('un logement aussi: meuble %s', (_, logement) => {
    const paquet = mkdtempSync(path.join(tmpdir(), 'duo-reserves-'));
    const put = (file: string, value: unknown): void => {
      mkdirSync(path.dirname(path.join(paquet, file)), { recursive: true });
      writeFileSync(path.join(paquet, file), JSON.stringify(value));
    };
    try {
      put('donnees/commun/meubles/lampe.json', { series: 'rue' });
      put('donnees-src/lieux/ville/lot.json', { series: ['rue'] });
      expect(fautesReserves(plan, paquet)).toEqual([]);
      put('donnees/lieux/aubrune/logements/chez-soi.json', { id: 'chez-soi', ...logement });
      expect(fautesReserves(plan, paquet).join()).toContain(
        'logements/chez-soi.json: « chez-soi »: « lampe » est réservé au lot de ville',
      );
    } finally {
      rmSync(paquet, { recursive: true, force: true });
    }
  });

  describe('FG: paquet factice', () => {
    let paquet = '';
    const put = (file: string, value: unknown): void => {
      mkdirSync(path.dirname(path.join(paquet, file)), { recursive: true });
      writeFileSync(
        path.join(paquet, file),
        typeof value === 'string' ? value : JSON.stringify(value),
      );
    };
    const [ressource] = plan.nature.ressources;
    if (ressource === undefined) throw new Error('nature vide');
    beforeEach(() => {
      paquet = mkdtempSync(path.join(tmpdir(), 'duo-reserves-'));
      put('donnees/commun/meubles/lampe.json', { id: 'lampe', series: 'rue' });
      put('donnees/commun/ressources/caisse.json', { id: 'caisse' });
      put('donnees-src/lieux/ville/lot.json', { series: ['rue'], ressources: ['caisse'] });
    });
    afterEach(() => {
      rmSync(paquet, { recursive: true, force: true });
    });

    it('FG01: une ressource réservée citée par le plan est refusée dès le contrôle', () => {
      const ressources = [{ ...ressource, fiche: 'caisse' }];
      const nature = { ...plan.nature, ressources };
      expect(fautesReserves({ ...plan, nature }, paquet)).toEqual([
        expect.stringMatching(
          /^dehors\/nature\.json: .*ressource « caisse » est réservée au lot de ville.*« ressources\[0\]\.fiche ».*À faire: /s,
        ),
      ]);
      const chezLui = { ...plan, lieu: { ...plan.lieu, id: 'ville' }, nature };
      expect(fautesReserves(chezLui, paquet)).toEqual([]);
    });

    it('FG02: une nature absente du plan ne pose pas son meuble', () => {
      const type_ressource = { ...plan.nature.type_ressource, 'nature-absente': 'lampe' };
      expect(
        fautesReserves({ ...plan, nature: { ...plan.nature, type_ressource } }, paquet),
      ).toEqual([]);
    });

    it('FJ04: un lieu à lots, ses quêtes et ses commerces aussi sont lus au contrôle', () => {
      const src = { ...plan, lieu: { ...plan.lieu, id: 'combe' } };
      put('donnees-src/lieux/combe/lot.json', { series: [] });
      put('donnees-src/lieux/combe/commerces/bazar.json', { sells: [{ prop: 'lampe' }] });
      expect(fautesReserves(src, paquet)).toEqual([
        expect.stringMatching(/^commerces\/bazar\.json: « lampe » est réservé au lot de ville/),
      ]);
    });

    it('FL: un objet de sac dont la fiche cite un meuble réservé passe ce contrôle, la fabrication le refuse', () => {
      // `pnpm lieu` lit le lieu, pas `commun/objets`: la faute est dans la fiche de l'objet, pas dans
      // le lieu qui le vend. `readLots`, que toute fabrication appelle, la voit.
      const lot = { schema: 1, series: ['rue'], portraits: [], pourquoi: 'essai' };
      put('donnees-src/lieux/ville/lot.json', { ...lot, ressources: ['caisse'] });
      put('donnees/commun/objets/lampe.json', { id: 'lampe' });
      put('donnees/lieux/aubrune/logements/chez-soi.json', { gifts: [{ item: 'lampe' }] });
      expect(readLots(paquet)).toHaveLength(1);
      put('donnees/commun/objets/lampe.json', { id: 'lampe', prop: 'lampe' });
      expect(fautesReserves(plan, paquet)).toEqual([]);
      expect(() => readLots(paquet)).toThrow(
        /cité par donnees\/commun\/objets\/lampe\.json, en « prop »/,
      );
    });

    it('FG04, FG05: fiche de lot illisible, mal écrite, série inconnue ou prise deux fois: dit en clair', () => {
      const lot = 'donnees-src/lieux/bourg/lot.json';
      for (const [value, attendu] of [
        ['{ "series": ', /bourg\/lot\.json: JSON illisible/],
        [{ series: 'rue' }, /bourg\/lot\.json: « series »/],
        [{ series: ['la Rue'] }, /bourg\/lot\.json: « series\.0 »/],
        [{ series: ['ruelle'] }, /bourg\/lot\.json: série « ruelle » d'aucun meuble/],
        [{ series: ['rue'] }, /ville\/lot\.json: série « rue » déjà dans le lot de bourg/],
        [{ ressources: ['caisse'] }, /ville\/lot\.json: ressource « caisse » déjà dans le lot/],
      ] as const) {
        put(lot, value);
        expect(fautesReserves(plan, paquet).join('\n'), JSON.stringify(value)).toMatch(attendu);
      }
    });
  });

  it('chez lui, il se pose', () => {
    const src = avec('bidon-d-huile', 'dehors');
    Object.assign(src.lieu, { id: 'hautefonte' });
    expect(
      fautes(() => {
        validerPlan(src, ctx);
      }).filter((f) => f.includes('réservé')),
    ).toEqual([]);
  });

  it('l’Atelier le refuse au moment de poser', () => {
    const pose = {
      op: 'poser',
      dans: 'dehors',
      meuble: {
        id: 'essai-bidon',
        type: 'bidon-d-huile',
        x: 352.5,
        y: 82.5,
        rotation: 0,
        pourquoi: 'essai',
        acte: 3,
      },
    } as const;
    expect(fautes(() => appliquerOperations(plan, [pose], ctx)).join()).toContain('réservé au lot');
  });
});
