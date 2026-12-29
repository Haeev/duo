// Rien sur les rails: ce qui est posé sur l'emprise d'une voie (train ou tram) fait refuser le plan,
// sauf ce qui fait partie de la voie, à sa place et dans son sens (`donnees-src/pose/voies.json`).
import { describe, expect, it } from 'vitest';
import { fabriquer } from '../outils/lieu/chaine';
import { ErreurPlan, type PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import { validerPlan } from '../outils/lieu/valider';

const LIEU = 'hautefonte';
const plan = lirePlan(dossierPlan(LIEU));
const ctx = chargerContexte(LIEU);

function fautes(src: PlanSource): string[] {
  try {
    validerPlan(src, ctx);
    return [];
  } catch (error) {
    if (error instanceof ErreurPlan) return [...error.fautes];
    throw error;
  }
}

/** Le plan avec un meuble d'essai de plus. */
function avec(type: string, x: number, y: number, rotation: 0 | 1 = 0): PlanSource {
  const essai = { id: 'essai-voie', type, x, y, rotation, pourquoi: 'essai du test', acte: 1 };
  return { ...plan, mobilier: { ...plan.mobilier, meubles: [...plan.mobilier.meubles, essai] } };
}

describe('voies dégagées', () => {
  it('les plans livrés n’ont rien sur leurs voies', () => {
    expect(fautes(plan)).toEqual([]);
    const aubrune = lirePlan(dossierPlan('aubrune'));
    expect(() => {
      validerPlan(aubrune, chargerContexte('aubrune'));
    }).not.toThrow();
  });

  it('une caisse sur la Ceinture est refusée, avec sa voie et de combien la rame mord', () => {
    const [faute, ...reste] = fautes(avec('caisse', 206.5, 470.5));
    expect(reste).toEqual([]);
    expect(faute).toMatch(/essai-voie.*tram-ceinture-sud.*mord de 1,37 m/);
  });

  it('l’emprise compte la taille et le sens du meuble: un fiacre en travers mord, le long non', () => {
    expect(fautes(avec('fiacre', 203.5, 440))).toEqual([]);
    expect(fautes(avec('fiacre', 203.5, 440, 1)).join()).toMatch(/tram-ceinture/);
  });

  it('une rame ne survole pas un trottoir: une bordure avancée devant une halle est refusée', () => {
    const avance = {
      nom: 'essai de bordure',
      rect: [208, 384, 1, 2] as [number, number, number, number],
      couleur: '#DDD3BF',
      nature: 'trottoir',
    };
    const src = { ...plan, sols: { ...plan.sols, parcelles: [...plan.sols.parcelles, avance] } };
    expect(fautes(src).join()).toMatch(/tram-depot.*trottoir/);
  });

  it('dans un coude, la caisse coupe le virage: l’emprise y est plus large qu’en ligne droite', () => {
    // Le coude de la voie 9 bis est en (84; 307): même distance à l’axe (1,7 m au bord), au nord.
    expect(fautes(avec('caisse', 60.5, 304.8))).toEqual([]);
    expect(fautes(avec('caisse', 82.8, 304.8)).join()).toMatch(/essai-voie.*voie-9bis/);
  });

  it('un butoir n’a sa place qu’au bout d’une voie, un portail qu’en travers et centré', () => {
    expect(fautes(avec('butoir-de-voie', 206, 363)).join()).toMatch(
      /tram-ceinture.*pas à cette place/,
    );
    expect(fautes(avec('butoir-de-voie', 62, 284)).join()).toMatch(/voie-9 .*pas à cette place/);
    expect(fautes(avec('butoir-de-voie', 202, 363))).toEqual([]);
    // Tourné le long de la voie, il ne ferme rien; où la Ceinture se poursuit, il n'y a pas de bout.
    expect(fautes(avec('butoir-de-voie', 202, 363, 1)).join()).toMatch(/tram-rapide.*pas à cette/);
    for (const y of [446.2, 447.5, 448.8])
      expect(fautes(avec('butoir-de-voie', 206, y)).join(), String(y)).toMatch(/tram-ceinture/);
    const portail = (edit: object): PlanSource => ({
      ...plan,
      mobilier: {
        ...plan.mobilier,
        meubles: plan.mobilier.meubles.map((m) =>
          m.id === 'ville-portail-tram' ? { ...m, ...edit } : m,
        ),
      },
    });
    expect(fautes(portail({ rotation: 1 })).join()).toMatch(/ville-portail-tram/);
    expect(fautes(portail({ x: 206.5 })).join()).toMatch(/ville-portail-tram/);
  });

  it('au-delà du bout d’une voie, un mètre et demi reste libre; en ligne droite, la largeur du train', () => {
    expect(fautes(avec('caisse', 202, 363.2)).join()).toMatch(/essai-voie.*tram-rapide/);
    expect(fautes(avec('caisse', 202, 364.7))).toEqual([]);
    expect(fautes(avec('caisse', 160, 301.9)).join()).toMatch(/essai-voie.*voie-9 /);
    expect(fautes(avec('caisse', 160, 302.1))).toEqual([]);
  });

  it('un bâtiment et une ressource sur une voie sont refusés comme un meuble', () => {
    const [bat] = plan.batiments.batiments.filter((b) => b.porte !== null);
    if (bat === undefined) throw new Error('plan sans bâtiment');
    const batiments = [
      ...plan.batiments.batiments,
      { ...bat, id: 'essai-bati', rect: [204, 430, 4, 4] as [number, number, number, number] },
    ];
    expect(fautes({ ...plan, batiments: { ...plan.batiments, batiments } }).join()).toMatch(
      /essai-bati.*tram-ceinture/,
    );
    const fouille = plan.nature.ressources.find((r) => r.nature === 'fouille');
    if (fouille === undefined) throw new Error('plan sans fouille');
    const ressources = [
      ...plan.nature.ressources,
      { ...fouille, id: 'essai-fouille', x: 60, y: 307 },
    ];
    expect(fautes({ ...plan, nature: { ...plan.nature, ressources } }).join()).toMatch(
      /essai-fouille.*voie-9bis/,
    );
  });

  it('la clôture de lisière aussi: la grille remise au bord de la voie 9 bis est refusée (S32)', async () => {
    const zones = structuredClone(plan.zones);
    const rapporte = async (src: PlanSource): Promise<string> =>
      (await fabriquer(src, ctx)).rapport.erreurs.join('\n');
    expect(await rapporte(plan)).not.toMatch(/clôture de lisière/);
    for (const point of zones.zones.E?.poly ?? []) if (point[0] === 88) point[0] = 63;
    expect(await rapporte({ ...plan, zones })).toMatch(/clôture de lisière.*voie-9bis/);
  });

  it('un verrou en travers d’une voie est refusé, sauf s’il la barre exprès (Aubrune)', async () => {
    const aubrune = lirePlan(dossierPlan('aubrune'));
    const regles = chargerContexte('aubrune');
    expect((await fabriquer(aubrune, regles)).rapport.erreurs).toEqual([]);
    const aretes = aubrune.chemins.aretes.map((e) =>
      e.verrou === 'V8' ? { ...e, classe: 'chemin' } : e,
    );
    const src = { ...aubrune, chemins: { ...aubrune.chemins, aretes } };
    expect((await fabriquer(src, regles)).rapport.erreurs.join()).toMatch(/verrou « v8 ».*ligne/);
  });
});
