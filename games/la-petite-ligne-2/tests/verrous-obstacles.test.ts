// Obstacles des verrous d'histoire (CA-15): un verrou factice ajouté au plan d'Aubrune, une seule
// entrée de données (`verrous` de dehors/chemins.json), reçoit à la fabrication ses objets, son
// emprise et son modèle, puis se dessine fermé, levé, ou en barrière de repli tant que son modèle
// attend l'artiste. La règle du catalogue (`pnpm lieu --verifier`) refuse un modèle inconnu.
import { Group, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { loadContent, type Content } from '../src/donnees/charger';
import { describePlace } from '../src/rendu/lieu/description';
import type { PlaceScene } from '../src/rendu/lieu/lieu';
import { mapStates } from '../src/rendu/lieu/presents';
import { LOCK_LOOK } from '../src/rendu/lieu/reglages-verrous';
import { HARVEST_LOOK } from '../src/rendu/lieu/reglages-recoltes';
import { openVolumeId } from '../src/rendu/lieu/verrous';
import { LockTransitions } from '../src/rendu/lieu/verrous-transition';
import { fabriquer } from '../outils/lieu/chaine';
import type { PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import { dataFiles, newSim } from './aides';

const ctx = chargerContexte('aubrune');
/** Modèles du catalogue des décors pris pour l'essai: un fermé et des restes livrés. */
const DELIVERED = 'garden-gate';
const REMAINS = 'garden-gate-double';

interface Lock {
  rects: { x: number; y: number; w: number; h: number }[];
  object: string | null;
  also?: string[];
  look: {
    model: string;
    open: string | null;
    sites: { object: string; x: number; y: number; yaw: number; width: number; depth: number }[];
  };
  says: string;
}
interface Carte {
  locks: Record<string, Lock>;
  objects: { id: string; type: string; x: number; y: number; rotation: number }[];
}

/** Le plan d'Aubrune avec un verrou de plus dans la tranchée (tw2 - tw4), sans autre changement. */
function withLock(modele: string, attente: Record<string, string> = {}): PlanSource {
  const src = structuredClone(lirePlan(dossierPlan('aubrune')));
  const chemins = src.chemins as {
    aretes: { a: string; b: string; verrou: string | null }[];
    verrous: Record<string, unknown>;
    modeles_attendus?: Record<string, string>;
  };
  const edge = chemins.aretes.find((a) => a.a === 'tw2' && a.b === 'tw4');
  if (edge === undefined) throw new Error('arête tw2 - tw4 absente');
  edge.verrou = 'V99';
  chemins.verrous.V99 = {
    acte: 2,
    x: 130,
    y: 97.5,
    obstacle: 'une barrière d’essai',
    leve: 'un fait d’essai',
    objet: 'barrière',
    modele,
    modele_ouvert: REMAINS,
    emprise: { largeur: 6, profondeur: 1 },
    pas_encore: 'Pas encore: essai.',
  };
  chemins.modeles_attendus = { ...chemins.modeles_attendus, ...attente };
  return src;
}

async function carteOf(
  src: PlanSource,
): Promise<{ carte: Carte; text: string; erreurs: readonly string[] }> {
  const fab = await fabriquer(src, ctx);
  const text = fab.fichiers.get('carte.json') ?? '';
  return { carte: JSON.parse(text) as Carte, text, erreurs: fab.rapport.erreurs };
}

function contentWith(text: string): Content {
  const files = dataFiles();
  files['lieux/aubrune/carte.json'] = JSON.parse(text) as unknown;
  return loadContent(files);
}

async function fautes(src: PlanSource): Promise<string> {
  try {
    await fabriquer(src, ctx);
    return '';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe('obstacles des verrous', () => {
  it('un verrou de plus: objets, emprise et modèle viennent de sa seule entrée de données', async () => {
    const { carte, erreurs } = await carteOf(withLock(DELIVERED));
    expect(erreurs.join('\n')).toBe('');
    const lock = carte.locks.v99;
    expect(lock).toBeDefined();
    if (lock === undefined) return;
    // Emprise de collision: l'obstacle vu de face (6 x 1, de talus à talus), rien de plus large.
    expect(lock.rects.map((r) => r.w * r.h)).toEqual([6]);
    expect(lock.look.model).toBe(DELIVERED);
    expect(lock.look.open).toBe(REMAINS);
    // Trois tronçons de 2 m en travers de la voie, à brique `passage`, celui du milieu d'abord.
    const pieces = carte.objects.filter((o) => o.id.startsWith('verrou-v99'));
    expect(pieces.map((o) => o.type)).toEqual(Array(3).fill('obstacle-de-verrou'));
    expect(lock.object).toBe('verrou-v99');
    expect(lock.also).toHaveLength(2);
    const [site] = lock.look.sites;
    expect(site?.object).toBe('verrou-v99');
    // Voie est-ouest: axe long du modèle en travers (nord-sud), pied au milieu de la tranchée.
    expect(Math.abs(Math.cos(site?.yaw ?? 1))).toBeLessThan(1e-3);
    expect(Math.abs((site?.y ?? 0) - 97.5)).toBeLessThanOrEqual(0.5);
    expect(lock.says).toBe('Pas encore: essai.');
  });

  it('la fabrication refuse un modèle hors du catalogue, sauf en liste d’attente; une attente livrée aussi', async () => {
    expect(await fautes(withLock('obstacle-inconnu'))).toMatch(
      /verrou « V99 »: le modèle « obstacle-inconnu » n'est pas au catalogue des décors/,
    );
    expect(
      await fautes(withLock('obstacle-inconnu', { 'obstacle-inconnu': 'commandé pour l’essai' })),
    ).toBe('');
    expect(await fautes(withLock(DELIVERED, { [DELIVERED]: 'déjà livré' }))).toMatch(
      /« garden-gate » est livré au catalogue des décors, retire-le de la liste d'attente/,
    );
  });

  it('le rendu montre le modèle livré au pied, puis les restes une fois levé', async () => {
    const { text } = await carteOf(withLock(DELIVERED));
    const content = contentWith(text);
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('Aubrune absente');
    const volumes = describePlace(content, place, [], undefined, false).volumes;
    const closed = volumes.find((v) => v.id === 'verrou-v99');
    expect(closed?.model).toBe(DELIVERED);
    expect(closed?.yaw).toBeDefined();
    expect(closed?.aimable).toBe(true);
    // Les tronçons de repli ne se dessinent pas: le modèle les remplace.
    expect(volumes.some((v) => v.id === 'verrou-v99-1-2')).toBe(false);
    expect(volumes.find((v) => v.id === openVolumeId('verrou-v99'))?.model).toBe(REMAINS);

    const sim = newSim(content);
    const look = { content, world: sim.world };
    const fermes = mapStates(look, place, 0, new Map());
    expect(fermes.get(openVolumeId('verrou-v99'))).toBe(HARVEST_LOOK.gone);
    expect(fermes.has('verrou-v99')).toBe(false);
    sim.world.progress.memory['aubrune.verrou.v99'] = { v: true, by: 'duo', day: 1 };
    const leves = mapStates(look, place, 0, new Map());
    expect(leves.get('verrou-v99')).toBe(HARVEST_LOOK.gone);
    expect(leves.get('verrou-v99-1-2')).toBe(HARVEST_LOOK.gone);
    expect(leves.has(openVolumeId('verrou-v99'))).toBe(false);
  });

  it('modèle en attente: chaque tronçon montre la barrière de repli, d’un bout à l’autre', async () => {
    const { text } = await carteOf(withLock('obstacle-attendu', { 'obstacle-attendu': 'essai' }));
    const content = contentWith(text);
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('Aubrune absente');
    const volumes = describePlace(content, place, [], undefined, false).volumes;
    const pieces = volumes.filter(
      (v) => v.id.startsWith('verrou-v99') && v.id !== openVolumeId('verrou-v99'),
    );
    expect(pieces.map((v) => v.model)).toEqual(Array(3).fill(LOCK_LOOK.fallback));
    expect(pieces.every((v) => v.aimable)).toBe(true);
  });
});

describe('transition à l’ouverture', () => {
  it('l’obstacle s’affaisse et part, les restes montent, en LOCK_LOOK.transition.seconds', async () => {
    const { text } = await carteOf(withLock(DELIVERED));
    const content = contentWith(text);
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('Aubrune absente');
    // Une scène réduite à ce que la transition lit: un objet par volume, sous une racine.
    const root = new Group();
    const shown = new Map<string, Object3D>();
    const scene = {
      objectOf: (id: string): Object3D | null => shown.get(id) ?? null,
    } as unknown as PlaceScene;
    const put = (id: string): void => {
      const object = new Group();
      object.name = id;
      root.add(object);
      shown.set(id, object);
    };
    put('verrou-v99');
    const sim = newSim(content);
    const look = { content, world: sim.world };
    const fx = new LockTransitions();
    fx.before(scene, look, place);
    fx.after(scene);
    expect(fx.active).toBe(0);
    // Le verrou se lève: l'obstacle part (copie), les restes arrivent.
    sim.world.progress.memory['aubrune.verrou.v99'] = { v: true, by: 'duo', day: 1 };
    fx.before(scene, look, place);
    shown.get('verrou-v99')?.removeFromParent();
    shown.delete('verrou-v99');
    put(openVolumeId('verrou-v99'));
    fx.after(scene);
    expect(fx.active).toBe(2);
    expect(root.children.some((c) => c.name === 'verrou-v99-depart')).toBe(true);
    expect(shown.get(openVolumeId('verrou-v99'))?.scale.y).toBeLessThan(0.1);
    fx.update(LOCK_LOOK.transition.seconds / 2);
    expect(fx.active).toBe(2);
    fx.update(LOCK_LOOK.transition.seconds);
    expect(fx.active).toBe(0);
    expect(root.children.some((c) => c.name === 'verrou-v99-depart')).toBe(false);
    expect(shown.get(openVolumeId('verrou-v99'))?.scale.y).toBe(1);
  });
});
