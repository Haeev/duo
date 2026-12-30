// Le simulateur de circulation (`outils/circulation-sim/`), sur une pointe du matin raccourcie: les
// règles de l'amendement de l'ADR 0026 tiennent avec la vraie foule. Les journées: `pnpm circulation`.
import { describe, expect, it } from 'vitest';
import { CADRES } from '../outils/circulation-sim/cadres';
import { obstacles } from '../outils/circulation-sim/gabarit';
import { lierBlocs, lirePlanDesTours, preparer } from '../outils/circulation-sim/plan';
import { charger, simuler } from '../outils/circulation-sim/simuler';

// 7 h 10 à 9 h: les voitures partent de leur place de repos, comme après un chargement.
const pointe = { jours: 1, heures: [8], de: 430, duree: 110 } as const;

describe('simulateur de circulation', () => {
  it('rien de posé dans le gabarit d’une voiture, le long de chaque file', async () => {
    const plan = lirePlanDesTours();
    // Les véhicules immobiles que le plan retire au branchement ne comptent pas.
    const genants = obstacles(await charger(), preparer(plan)).filter(
      (o) => !plan.aLever.includes(o.id),
    );
    expect(genants.map((o) => `${o.id}, tour ${o.tour}: ${o.libre.toFixed(2)} m`)).toEqual([]);
  });

  it('la file est une boucle: deux blocs trop proches de part et d’autre du départ n’en font qu’un', () => {
    // Séparés, une voiture s'arrête entre eux et attend l'un sans jamais rendre l'autre.
    const tour = { longueur: 5, tour: 200 };
    const passage = { de: 190, a: 195, groupe: 3 };
    const [bloc, ...reste] = lierBlocs(tour, [{ de: -1, a: 8, id: 1 }], [passage]);
    expect(reste).toEqual([]);
    expect(bloc).toEqual({
      ...{ de: -10, a: 8, zones: [{ id: 1, a: 8 }] },
      passages: [{ de: -10, a: -5, groupe: 3 }],
    });
    // Une voiture tient entre eux: ils restent deux.
    expect(lierBlocs(tour, [{ de: 4, a: 8, id: 1 }], [passage])).toHaveLength(2);
  });

  it('à la pointe, personne ne se bloque ni ne se touche, et la foule n’attend pas longtemps', async () => {
    const r = await simuler({ ...pointe, joueurs: 'aucun' });
    const [huit] = r.fenetres;
    if (huit === undefined) throw new Error('fenêtre absente');
    expect(huit.enService).toBeGreaterThan(huit.secondes * 6);
    expect(r.attentes).toEqual([]);
    expect([r.contacts, r.boucles, r.traverses, r.traversesArret]).toEqual([0, 0, 0, 0]);
    expect(huit.arret.duree).toBeLessThan(30);
    expect(r.attentePassant).toBeLessThan(18);
    expect(r.minuteSonnettes).toBeLessThanOrEqual(3);
    // La mesure voit bien quelque chose: des gens au bord, des voitures et des trams dans le cadre.
    expect(huit.amas.nombre).toBeGreaterThan(5);
    expect(huit.amas.coin).toBeGreaterThan(3);
    const boulevard = huit.vues[CADRES.findIndex((c) => c.nom === 'boulevard')];
    expect(boulevard?.voiture).toBeGreaterThan(0);
    expect(boulevard?.roule).toBeGreaterThan(boulevard?.voiture ?? Infinity);
  });

  // Les autres façons de gêner et les journées entières: `pnpm circulation`, `tests/longues/`.
  it.each(['plantes', 'parlent'] as const)(
    'deux joueurs sur les files (%s) n’arrêtent pas la ville et ne sont pas touchés',
    async (joueurs) => {
      const r = await simuler({ ...pointe, joueurs });
      expect(r.attentes).toEqual([]);
      expect([r.contacts, r.contactsJoueur, r.boucles]).toEqual([0, 0, 0]);
      expect(r.fenetres[0]?.arret.duree ?? Infinity).toBeLessThan(60);
      expect(r.depasse.duree).toBeLessThan(60);
      expect(r.minuteSonnettes).toBeLessThanOrEqual(3);
    },
  );

  // Sans lui, « jamais touché » serait vrai quoi qu'il arrive: le 30 décembre, le compteur était muet.
  it('un joueur posé de force dans une voiture qui roule est compté comme touché', async () => {
    const r = await simuler({ ...pointe, duree: 20, joueurs: 'dedans' });
    expect(r.contactsJoueur).toBeGreaterThan(100);
  });

  // Tout état « occupé » pose d'abord le joueur au bord (essai « parlent »); ici, le pire: il y est resté.
  it('deux joueurs occupés, restés sur la file: jamais touchés, et eux seuls font attendre', async () => {
    const r = await simuler({ ...pointe, joueurs: 'occupes' });
    expect(r.occupees.length).toBeGreaterThan(0);
    // Le temps qui leur est dû sort seul des attentes: une fois partis, tout repart comme d'habitude.
    expect(r.attentes).toEqual([]);
    // Chacun reste au plus 2 min au même endroit: personne ne lui doit davantage.
    expect(r.occupeePire).toBeLessThan(120);
    expect([r.contacts, r.contactsJoueur, r.pousse, r.traverses]).toEqual([0, 0, 0, 0]);
  });

  // Le 30 décembre, une voiture y gardait le carrefour devant un joueur et en bloquait deux autres 83 s;
  // une autre y perdait son tour à chaque passage du joueur, 48 s. Les 24 heures: `tests/longues/`.
  it.each([7, 23, 101])(
    'au carrefour de la Lampisterie, un joueur qui va et vient n’arrête personne longtemps (foule %i)',
    async (graine) => {
      const r = await simuler({
        ...{ jours: 1, heures: [8], de: 300, duree: 220 },
        ...{ joueurs: 'marchent', graine },
      });
      expect(r.attentes).toEqual([]);
      // Sur toute la durée simulée, pas seulement de 8 h à 9 h.
      expect(Math.max(...[...r.pires.values()].map((p) => p.duree))).toBeLessThan(60);
      expect(r.fenetres[0]?.arret.duree ?? Infinity).toBeLessThan(60);
      expect([r.contacts, r.contactsJoueur, r.traverses]).toEqual([0, 0, 0]);
    },
  );

  it.each(['fige', 'file'] as const)(
    'l’heure figée par une scène, ou qui file: personne n’est traversé, et la ville repart (%s)',
    async (cas) => {
      const r = await simuler({
        ...{ jours: 1, heures: [18], de: 1050, duree: 60 },
        ...{ joueurs: 'aucun', cas },
      });
      expect(r.attentes).toEqual([]);
      expect([r.contacts, r.boucles, r.traverses, r.traversesArret]).toEqual([0, 0, 0, 0]);
    },
  );
});
