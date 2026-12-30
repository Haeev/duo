// Portes des bâtiments dégagées (mots du client, 30 décembre: « des éléments sont devant des
// portes »): rien de posé au sol sur la case d'arrivée d'une porte ni dans la bande devant elle.
// La carte est factice: une maison de 6 m sur 4, un objet posé par cas.
import { describe, expect, it } from 'vitest';
import { accepter, type CarteArbres } from '../outils/coherence';
import { controlerPortes, REGLE_PORTE } from '../outils/lieu/coherence-portes';
import { chargerDonneesPose } from '../outils/lieu/source-pose';

const DONNEES = chargerDonneesPose();

type Objet = CarteArbres['objects'][number];

const objet = (type: string, x: number, y: number, plus: Partial<Objet> = {}): Objet => ({
  id: 'o',
  type,
  x,
  y,
  rotation: 0,
  ...plus,
});

/** Une maison de (10; 10) à (16; 14), sa porte où l'on veut. */
const carte = (door: { x: number; y: number }, ...objects: Objet[]): CarteArbres => ({
  width: 30,
  height: 30,
  buildings: { maison: { rect: { x: 10, y: 10, w: 6, h: 4 }, door } },
  objects,
});
const SUD = { x: 13.5, y: 14 };
const juger = (c: CarteArbres, donnees = DONNEES) => controlerPortes(c, donnees);

describe('portes des bâtiments dégagées', () => {
  it('un réverbère sur le seuil: alerte, qui nomme l’objet et le bâtiment', () => {
    const [d, ...autres] = juger(carte(SUD, objet('reverbere', 13.5, 14.5)));
    expect(autres).toEqual([]);
    expect(d).toMatchObject({ regle: REGLE_PORTE, id: 'o', gravite: 'alerte' });
    expect(d?.raison).toContain('« maison »');
  });

  it('le même réverbère 2 m à côté: rien', () => {
    expect(juger(carte(SUD, objet('reverbere', 15.5, 14.5)))).toEqual([]);
  });

  it('une lanterne déclarée au mur par sa fiche: rien', () => {
    expect(juger(carte(SUD, objet('lanterne-de-porte', 13.5, 14.5)))).toEqual([]);
  });

  it('dans la bande devant la case d’arrivée: alerte; au-delà: rien', () => {
    expect(juger(carte(SUD, objet('reverbere', 13.5, 15.5)))).toHaveLength(1);
    expect(juger(carte(SUD, objet('reverbere', 13.5, 16.5)))).toEqual([]);
  });

  it.each([
    ['nord', { x: 13.5, y: 10 }, [13.5, 9.5], [13.5, 14.5]],
    ['est', { x: 16, y: 12.5 }, [16.5, 12.5], [9.5, 12.5]],
    ['ouest', { x: 10, y: 12.5 }, [9.5, 12.5], [16.5, 12.5]],
  ] as const)('porte au %s: le devant se juge dans le sens où elle regarde', (_c, porte, a, b) => {
    expect(juger(carte(porte, objet('reverbere', a[0], a[1])))).toHaveLength(1);
    expect(juger(carte(porte, objet('reverbere', b[0], b[1])))).toEqual([]);
  });

  it('un arbre, un décor de fête, un objet sous condition: jugés aussi', () => {
    const when = [{ type: 'date' }];
    for (const type of ['tilleul', 'lumignon', 'herbes-hautes'])
      expect(juger(carte(SUD, objet(type, 13.5, 14.5, { when })))).toHaveLength(1);
  });

  it('posé sur un autre meuble: c’est le porteur qui compte', () => {
    expect(juger(carte(SUD, objet('lampe-de-table', 13.5, 14.5, { on: 'etal' })))).toEqual([]);
  });

  it('une grande porte se garde libre sur toute sa largeur', () => {
    const c = carte(SUD, objet('reverbere', 15, 14.5));
    expect(juger(c)).toEqual([]);
    expect(controlerPortes(c, DONNEES, new Map([['maison', 2.6]]))).toHaveLength(1);
  });

  it('une porte peinte sur la façade se juge comme la porte du plan', () => {
    const peinte = { batiment: 'maison', x: 11, y: 14, largeur: 2 };
    const c = carte({ x: 16, y: 12.5 }, objet('reverbere', 11.5, 14.5));
    expect(juger(c)).toEqual([]);
    const [d, ...autres] = controlerPortes(c, DONNEES, new Map(), [peinte]);
    expect(autres).toEqual([]);
    expect(d).toMatchObject({ regle: REGLE_PORTE, id: 'o' });
    expect(d?.raison).toContain('porte peinte');
  });

  it('la porte du plan prend la largeur de celle que le rendu peint à sa place', () => {
    const peinte = { batiment: 'maison', x: 13.5, y: 14, largeur: 2.3 };
    const c = carte(SUD, objet('reverbere', 14.9, 14.5), objet('reverbere', 13.5, 14.5));
    expect(juger(c)).toHaveLength(1);
    expect(controlerPortes(c, DONNEES, new Map(), [peinte])).toHaveLength(2);
  });

  it('une plateforme sans porte: rien', () => {
    const quai = { maison: { rect: { x: 10, y: 10, w: 6, h: 4 }, door: null } };
    const c = carte(SUD, objet('reverbere', 13.5, 14.5));
    expect(juger({ ...c, buildings: quai })).toEqual([]);
  });

  it('la règle se coupe et change de gravité par les données', () => {
    const c = carte(SUD, objet('reverbere', 13.5, 14.5));
    const avec = (reglage: { active?: boolean; gravite?: 'erreur' }) =>
      juger(c, {
        ...DONNEES,
        regles: {
          ...DONNEES.regles,
          portes_dehors: { ...DONNEES.regles.portes_dehors, ...reglage },
        },
      });
    expect(avec({ active: false })).toEqual([]);
    expect(avec({ gravite: 'erreur' }).map((d) => d.gravite)).toEqual(['erreur']);
  });

  it('une exception écrite avec sa raison accepte le cas, à cette place seulement', () => {
    const trouves = juger(carte(SUD, objet('reverbere', 13.5, 14.5)));
    const voulue = {
      regle: REGLE_PORTE,
      sujet: 'o',
      place: [13.5, 14.5] as [number, number],
      faute: trouves[0]?.raison ?? '',
      raison: 'la porte est murée, on n’y entre plus',
    };
    expect(accepter(trouves, [voulue]).diagnostics).toEqual([]);
    const bouge = juger(carte(SUD, objet('reverbere', 13, 14.5)));
    expect(accepter(bouge, [voulue]).diagnostics).toHaveLength(2);
  });
});
