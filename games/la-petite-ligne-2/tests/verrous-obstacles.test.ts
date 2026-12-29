// Obstacles des verrous d'histoire (CA-15): un verrou factice ajouté au plan d'Aubrune, une seule
// entrée de données (`verrous` de dehors/chemins.json), reçoit à la fabrication ses objets, son
// emprise et son modèle, puis se dessine fermé, levé, ou en barrière de repli tant que son modèle
// attend l'artiste. La règle du catalogue (`pnpm lieu --verifier`) refuse un modèle inconnu.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Group, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { loadContent, type Content } from '../src/donnees/charger';
import { boxOf, describePlace } from '../src/rendu/lieu/description';
import { DECOR_MANIFEST } from '../src/rendu/lieu/decors-manifeste';
import { Occlusion } from '../src/rendu/occultation';
import { lockObjects, locksOf } from '../src/simulation/lieux/verrous';
import type { PlaceScene } from '../src/rendu/lieu/lieu';
import { mapStates } from '../src/rendu/lieu/presents';
import { LOCK_LOOK } from '../src/rendu/lieu/reglages-verrous';
import { HARVEST_LOOK } from '../src/rendu/lieu/reglages-recoltes';
import { lockVolumes, openVolumeId } from '../src/rendu/lieu/verrous';
import { LockTransitions } from '../src/rendu/lieu/verrous-transition';
import { fabriquer } from '../outils/lieu/chaine';
import type { PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import { dataFiles, gameContent, newSim } from './aides';
import { blockedCells, walkFromArrival } from './aides-acces';
import { moveBody, type Blockers } from '../src/simulation/noyau/grille';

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
    // Au quart de tour de son emprise, pas au cap exact du chemin (voir « calage » plus bas).
    expect(closed?.yaw).toBeUndefined();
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

  it('un pied surcharge modèle, restes et emprise par données seulement; une arête sans ce verrou est refusée', async () => {
    const src = withLock(DELIVERED);
    const verrous = (src.chemins as { verrous: Record<string, Record<string, unknown>> }).verrous;
    const v99 = verrous.V99;
    if (v99 === undefined) throw new Error('V99 absent');
    v99.pieds = [
      {
        arete: ['tw4', 'tw2'],
        modele: REMAINS,
        modele_ouvert: null,
        emprise: { largeur: 4, profondeur: 1 },
        raison: 'essai',
      },
    ];
    const { carte, erreurs } = await carteOf(src);
    expect(erreurs.join('\n')).toBe('');
    const lock = carte.locks.v99;
    expect(lock?.rects.map((r) => r.w * r.h)).toEqual([4]);
    const site = lock?.look.sites[0] as { model?: string; open?: string | null } | undefined;
    expect(site?.model).toBe(REMAINS);
    expect(site?.open).toBeNull();
    // Le verrou garde ses champs: seul ce pied change.
    expect(lock?.look.model).toBe(DELIVERED);
    const content = contentWith(JSON.stringify(carte));
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('Aubrune absente');
    const volumes = describePlace(content, place, [], undefined, false).volumes;
    expect(volumes.find((v) => v.id === 'verrou-v99')?.model).toBe(REMAINS);
    expect(volumes.some((v) => v.id === openVolumeId('verrou-v99'))).toBe(false);

    v99.pieds = [{ arete: ['tw2', 'quai'], raison: 'essai' }];
    expect(await fautes(src)).toMatch(/pied « quai - tw2 »: aucune arête de ce verrou/);
  });

  it('V4: le portail de la cour et, sur la berge, son portillon, chacun son modèle', () => {
    const content = gameContent();
    const place = content.places.aubrune;
    const lock = place?.map.locks?.v4;
    if (place === undefined || lock?.look === undefined) throw new Error('V4 absent');
    // Le second pied: 3 x 1 (cases x 142 à 144, y 124), centré sur le chemin en x 143,5.
    expect(lock.rects[1]).toEqual({ x: 142, y: 124, w: 3, h: 1 });
    const [gate, wicket] = lock.look.sites;
    expect(gate?.model).toBeUndefined();
    expect(wicket?.model).toBe('wicket-mill');
    expect(wicket?.open).toBe('wicket-mill-open');
    const volumes = describePlace(content, place, [], undefined, false).volumes;
    expect(volumes.find((v) => v.id === gate?.object)?.model).toBe('gate-padlocked');
    // `wicket-mill` est livré (2026-12-05): un seul modèle pour le pied, posé sur son premier
    // tronçon; l'autre tronçon de repli ne montre plus rien.
    const pieces = wicket?.pieces ?? [];
    expect(pieces).toHaveLength(2);
    expect(pieces.map((id) => volumes.find((v) => v.id === id)?.model)).toEqual([
      'wicket-mill',
      undefined,
    ]);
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

// ---- Aubrune telle qu'elle est livrée: les douze verrous ----

/** Emprise au sol d'un nœud racine du GLB (m, repère du modèle: x, z), transformations comprises. */
function glbFootprints(
  file: string,
): Map<string, { x0: number; x1: number; z0: number; z1: number }> {
  const bytes = readFileSync(file);
  const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8')) as {
    scenes: { nodes: number[] }[];
    nodes: {
      name?: string;
      mesh?: number;
      children?: number[];
      translation?: number[];
      rotation?: number[];
      scale?: number[];
    }[];
    meshes: { primitives: { attributes: { POSITION: number } }[] }[];
    accessors: { min?: number[]; max?: number[] }[];
  };
  type M = number[]; // matrice 4 x 4 par colonnes
  const mul = (a: M, b: M): M =>
    Array.from({ length: 16 }, (_, i) => {
      const c = Math.floor(i / 4);
      const r = i % 4;
      let t = 0;
      for (let k = 0; k < 4; k++) t += (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0);
      return t;
    });
  const local = (n: (typeof json.nodes)[number]): M => {
    const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
    const [sx, sy, sz] = n.scale ?? [1, 1, 1];
    const [tx, ty, tz] = n.translation ?? [0, 0, 0];
    const qx = x ?? 0;
    const qy = y ?? 0;
    const qz = z ?? 0;
    const qw = w ?? 1;
    const a = sx ?? 1;
    const b = sy ?? 1;
    const c = sz ?? 1;
    return [
      (1 - 2 * (qy * qy + qz * qz)) * a,
      2 * (qx * qy + qz * qw) * a,
      2 * (qx * qz - qy * qw) * a,
      0,
      2 * (qx * qy - qz * qw) * b,
      (1 - 2 * (qx * qx + qz * qz)) * b,
      2 * (qy * qz + qx * qw) * b,
      0,
      2 * (qx * qz + qy * qw) * c,
      2 * (qy * qz - qx * qw) * c,
      (1 - 2 * (qx * qx + qy * qy)) * c,
      0,
      tx ?? 0,
      ty ?? 0,
      tz ?? 0,
      1,
    ];
  };
  const out = new Map<string, { x0: number; x1: number; z0: number; z1: number }>();
  for (const root of json.scenes[0]?.nodes ?? []) {
    const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    const walk = (i: number, parent: M): void => {
      const node = json.nodes[i];
      if (node === undefined) return;
      const m = mul(parent, local(node));
      for (const p of node.mesh === undefined ? [] : (json.meshes[node.mesh]?.primitives ?? [])) {
        const acc = json.accessors[p.attributes.POSITION];
        const lo = acc?.min ?? [0, 0, 0];
        const hi = acc?.max ?? [0, 0, 0];
        for (const cx of [lo[0] ?? 0, hi[0] ?? 0])
          for (const cy of [lo[1] ?? 0, hi[1] ?? 0])
            for (const cz of [lo[2] ?? 0, hi[2] ?? 0]) {
              const x = (m[0] ?? 0) * cx + (m[4] ?? 0) * cy + (m[8] ?? 0) * cz + (m[12] ?? 0);
              const z = (m[2] ?? 0) * cx + (m[6] ?? 0) * cy + (m[10] ?? 0) * cz + (m[14] ?? 0);
              box.x0 = Math.min(box.x0, x);
              box.x1 = Math.max(box.x1, x);
              box.z0 = Math.min(box.z0, z);
              box.z1 = Math.max(box.z1, z);
            }
      }
      for (const child of node.children ?? []) walk(child, m);
    };
    walk(root, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    out.set(json.nodes[root]?.name ?? '', box);
  }
  return out;
}

describe('les douze verrous d’Aubrune, fermés', () => {
  const content = gameContent();
  const place = content.places.aubrune;
  if (place === undefined) throw new Error('Aubrune absente');
  const volumes = describePlace(content, place, [], undefined, false).volumes;
  const locks = [...locksOf(place)];

  it('un obstacle fermé ne s’efface jamais devant le joueur, même contre lui ou visé de près', () => {
    // Défaut bloquant du 2026-12-05: le modèle fermé entrait dans l'occultation et s'effaçait
    // dès que le rayon du joueur vers la caméra le frôlait; restait la collision, invisible.
    const pieces = new Set(locks.flatMap(([, lock]) => [...lockObjects(lock)]));
    expect(locks.length).toBe(12);
    const shown = volumes.filter((v) => pieces.has(v.id));
    expect(shown.length).toBeGreaterThanOrEqual(locks.length);
    expect(shown.filter((v) => v.occludes).map((v) => v.id)).toEqual([]);
    // Le même chemin que la scène: seuls les volumes `occludes` entrent dans l'occultation. Le
    // joueur contre chaque obstacle, caméra du jeu au sud-est: rien d'un verrou ne s'efface.
    const occlusion = new Occlusion();
    for (const v of volumes) if (v.occludes) occlusion.add(boxOf(v));
    const toCamera = { x: 0.45, y: 0.75, z: 0.48 };
    for (const v of shown) {
      for (const [dx, dy] of [
        [0, 0],
        [0.8, 0],
        [-0.8, 0],
        [0, 0.8],
        [0, -0.8],
      ])
        occlusion.update(1, [{ x: v.x + (dx ?? 0), y: 0, z: v.y + (dy ?? 0) }], toCamera);
      expect(occlusion.isHidden(v.id)).toBe(false);
    }
  });

  it('calage: chaque modèle posé est centré sur son emprise à 0,15 m près, sans en déborder en travers', () => {
    const fileOf = new Map<string, string>();
    const sizes = new Map<string, { x0: number; x1: number; z0: number; z1: number }>();
    // Le modèle de chaque pied (celui du verrou, sauf surcharge); un pied sans modèle (le sol du
    // gué emporté) ou dont le modèle attend l'artiste n'a rien à caler.
    const modelOf = (lock: (typeof locks)[number][1], i: number): string | null =>
      lock.look?.sites[i]?.model ?? lock.look?.model ?? null;
    for (const [, lock] of locks)
      lock.look?.sites.forEach((_, i) => {
        const model = modelOf(lock, i);
        const entry = model === null ? undefined : DECOR_MANIFEST.models[model];
        if (model !== null && entry !== undefined) fileOf.set(model, entry.file);
      });
    for (const file of new Set(fileOf.values())) {
      const path = fileURLToPath(new URL(`../assets/commun/decors/${file}`, import.meta.url));
      for (const [name, box] of glbFootprints(path)) sizes.set(name, box);
    }
    const faults: string[] = [];
    for (const [id, lock] of locks) {
      const look = lock.look;
      if (look === undefined) continue;
      look.sites.forEach((site, i) => {
        const model = modelOf(lock, i);
        if (model === null || DECOR_MANIFEST.models[model] === undefined) return;
        const rect = lock.rects[i];
        const volume = volumes.find((v) => v.id === site.object);
        const box = sizes.get(model);
        if (rect === undefined || volume === undefined || box === undefined) {
          faults.push(`${id}[${String(i)}]: emprise, volume ou modèle introuvable`);
          return;
        }
        // Repère Three.js: rotation autour de Y, x' = x cos + z sin, z' = -x sin + z cos.
        const a = volume.yaw ?? (volume.rotation * Math.PI) / 2;
        const xs: number[] = [];
        const zs: number[] = [];
        for (const x of [box.x0, box.x1])
          for (const z of [box.z0, box.z1]) {
            xs.push(volume.x + x * Math.cos(a) + z * Math.sin(a));
            zs.push(volume.y - x * Math.sin(a) + z * Math.cos(a));
          }
        const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const mz = (Math.min(...zs) + Math.max(...zs)) / 2;
        const gap = Math.hypot(mx - (rect.x + rect.w / 2), mz - (rect.y + rect.h / 2));
        if (gap > 0.15) faults.push(`${id}[${String(i)}]: modèle à ${gap.toFixed(2)} m du centre`);
        // En travers du passage (le long de la largeur de l'emprise), le modèle tient dans ses cases.
        const across = site.rotation % 2 === 0 ? 'x' : 'y';
        const lo = across === 'x' ? Math.min(...xs) - rect.x : Math.min(...zs) - rect.y;
        const hi =
          across === 'x' ? Math.max(...xs) - rect.x - rect.w : Math.max(...zs) - rect.y - rect.h;
        const over = Math.max(-lo, hi);
        if (over > 0.15)
          faults.push(`${id}[${String(i)}]: déborde de ${over.toFixed(2)} m en travers`);
        // Dans le sens du passage, un modèle plus épais que ses cases (les frênes couchés de V2b:
        // 2,2 m pour 2) en sort un peu; un cap en biais, lui, l'en sortait de 0,65 m (V4) à 0,75 m (V6).
        const lo2 = across === 'y' ? Math.min(...xs) - rect.x : Math.min(...zs) - rect.y;
        const hi2 =
          across === 'y' ? Math.max(...xs) - rect.x - rect.w : Math.max(...zs) - rect.y - rect.h;
        const out = Math.max(-lo2, hi2);
        if (out > 0.25)
          faults.push(`${id}[${String(i)}]: sort de ${out.toFixed(2)} m de ses cases`);
      });
    }
    expect(faults).toEqual([]);
  });
});

// Revue 8, N26 (2026-12-05): le saule de V1 ferme la berge sans couper le potager des joueurs.
describe('V1: le saule ferme la berge, le jardin reste d’un seul tenant', () => {
  const content = gameContent();
  const place = content.places.aubrune;
  if (place === undefined) throw new Error('Aubrune absente');
  const { width } = place.map;
  const potager = place.map.objects.find((o) => o.id === 'potager');
  if (potager === undefined) throw new Error('potager absent');
  const at = (x: number, y: number): number => Math.floor(y) * width + Math.floor(x);
  const lock = place.map.locks?.v1;
  if (lock === undefined) throw new Error('verrou v1 absent');
  const [rect] = lock.rects;
  if (rect === undefined) throw new Error('emprise de v1 absente');
  /** Une case de la berge de chaque côté du saule, au milieu de son emprise. */
  const berge = rect.y + Math.floor(rect.h / 2);

  it('fermé, on ne passe pas d’est en ouest, ni par la berge ni par le jardin; levé, si', () => {
    const closed = walkFromArrival(content, place, new Set()).cells;
    expect(closed.has(at(rect.x + rect.w, berge))).toBe(true);
    expect(closed.has(at(rect.x - 1, berge))).toBe(false);
    // Le bout de l'Île (bw2) et toute la berge de l'acte 2 au nord-ouest restent fermés.
    const bw2 = place.map.points.bw2;
    expect(bw2 === undefined ? true : closed.has(at(bw2.x, bw2.y))).toBe(false);
    // Rien de l'acte 1 n'est enfermé derrière: allée, poulailler, porte de la maison.
    for (const id of ['jd', 'jo', 'hd']) {
      const p = place.map.points[id];
      expect([id, p !== undefined && closed.has(at(p.x, p.y))]).toEqual([id, true]);
    }
    const opened = walkFromArrival(content, place, new Set(['v1'])).cells;
    expect(opened.has(at(rect.x - 1, berge))).toBe(true);
    expect(opened.has(at(rect.x, berge))).toBe(true);
  });

  it('les 24 cases du potager sont atteintes à pied, verrous fermés, sans haie ni mur dessus', () => {
    const def = content.props[potager.type];
    expect(def?.size).toEqual({ w: 6, h: 4 });
    const closed = walkFromArrival(content, place, new Set()).cells;
    const left = potager.x - 3;
    const top = potager.y - 2;
    const unreached: string[] = [];
    for (let cy = 0; cy < 4; cy++)
      for (let cx = 0; cx < 6; cx++) {
        // Une case de terre (1 m) chevauche deux rangs de la grille de marche: l'un suffit.
        const x = left + cx + 0.5;
        const ys = [top + cy + 0.25, top + cy + 0.75];
        if (!ys.some((y) => closed.has(at(x, y))))
          unreached.push(`${String(x)},${String(top + cy + 0.5)}`);
      }
    expect(unreached).toEqual([]);
    // Aucun plein de la carte (haie de lisière, mur) sur la terre ni sur l'allée devant la façade.
    const overlaps = place.map.blocked.filter(
      (r) => r.x < left + 6 && r.x + r.w > left && r.y < top + 4 && r.y + r.h > top - 1,
    );
    expect(overlaps).toEqual([]);
  });
});

/** Les cases bloquées d'Aubrune, verrous `open` levés, en obstacles de la vraie marche du jeu. */
function blockersOf(content: Content, open: ReadonlySet<string>): Blockers {
  const place = content.places.aubrune;
  if (place === undefined) throw new Error('Aubrune absente');
  const { width, height } = place.map;
  const fixed = blockedCells(content, place, open);
  return { width, height, fixed, props: new Uint8Array(width * height) };
}

/** Pousse le corps (rayon du jeu) vers (dx, dy) à pas de 5 cm, 10 m en tout; rend ses positions. */
function push(
  b: Blockers,
  x: number,
  y: number,
  dx: number,
  dy: number,
  radius: number,
): { x: number; y: number }[] {
  const pos = { x, y };
  const norm = Math.hypot(dx, dy);
  const out: { x: number; y: number }[] = [];
  for (let k = 0; k < 200; k++) {
    moveBody(b, pos, (dx / norm) * 0.05, (dy / norm) * 0.05, radius);
    out.push({ x: pos.x, y: pos.y });
  }
  return out;
}

const DIRECTIONS_SUD = [
  [0, 1],
  [1, 1],
  [-1, 1],
  [1, 0.3],
  [0.3, 1],
] as const;

// Revue 8, N28 (2026-12-05): la haie de la berge court d'un seul trait jusqu'au saule (limite des
// zones B et R redressée en x 165 à 167): plus de bout de haie décalé d'une rangée, plus de jour
// de 0,4 m entre les deux. Le corps du jeu, poussé de toutes parts contre la jonction, ne passe pas.
describe('V1: la haie de la berge rejoint le saule sans jour', () => {
  const content = gameContent();
  const place = content.places.aubrune;
  if (place === undefined) throw new Error('Aubrune absente');
  const { width } = place.map;
  const [rect] = place.map.locks?.v1?.rects ?? [];
  if (rect === undefined) throw new Error('emprise de v1 absente');
  const { radius } = content.settings.movement;
  /** La rangée de la haie: celle sous la couronne du saule (bout nord de son emprise). */
  const hedgeRow = rect.y + 1;

  it('une seule rangée de haie jusqu’au saule, le jardin au nord et la berge au sud libres', () => {
    const cells = blockedCells(content, place, new Set(['v1']));
    const rows: string[] = [];
    for (let x = rect.x - 6; x < rect.x; x++) {
      const column = [-1, 0, 1].map((dy) => cells[(hedgeRow + dy) * width + x]).join('');
      if (column !== '010') rows.push(`${String(x)}: ${column}`);
    }
    expect(rows).toEqual([]);
  });

  it('fermé, le corps poussé contre la jonction haie-saule reste de son côté', () => {
    const b = blockersOf(content, new Set());
    const leaks: string[] = [];
    const note = (from: string, p: { x: number; y: number }): void => {
      leaks.push(`${from}: ${p.x.toFixed(2)},${p.y.toFixed(2)}`);
    };
    // Depuis le jardin, au pied de la haie, sur ses trois derniers mètres et contre la couronne.
    for (const x0 of [rect.x - 2.5, rect.x - 1.5, rect.x - 0.5, rect.x - 0.3])
      for (const [dx, dy] of DIRECTIONS_SUD)
        for (const p of push(b, x0, hedgeRow - 0.5, dx, dy, radius))
          if (p.y + radius > hedgeRow + 1e-9 || p.x + radius > rect.x + 1e-9)
            note(`jardin ${String(x0)} (${String(dx)},${String(dy)})`, p);
    // Depuis la berge, au sud de la haie, vers le jardin et vers l'est.
    for (const x0 of [rect.x - 2.5, rect.x - 1.5, rect.x - 0.5, rect.x - 0.3])
      for (const [dx, dy] of DIRECTIONS_SUD)
        for (const p of push(b, x0, hedgeRow + 1.5, dx, -dy, radius))
          if (p.y - radius < hedgeRow + 1 - 1e-9 || p.x + radius > rect.x + 1e-9)
            note(`berge ${String(x0)} (${String(dx)},${String(-dy)})`, p);
    expect(leaks).toEqual([]);
  });
});

// Revue 8, N27 (2026-12-05): la masse sud de l'édicule de V10 est réduite à la colonne du muret
// (x 356, y 32 à 37) et au talus (y 35 à 37); la pelouse au sud-est (x 357 à 360, y 32 à 35)
// devient un recoin du côté du tunnel, fermé par le muret à l'ouest et le talus au sud.
// L'étanchéité se juge autour de l'édicule (x 340 à 370, y 14 à 48): les deux côtés se rejoignent
// aussi par le reste du lieu (le belvédère par la Côte, le tunnel par la voie), c'est voulu, V10
// n'est qu'un raccourci.
describe('V10: fermé, l’édicule ne se contourne ni par la pelouse ni par le talus', () => {
  const content = gameContent();
  const place = content.places.aubrune;
  if (place === undefined) throw new Error('Aubrune absente');
  const aubrune = place; // type resserré, conservé dans les fonctions déclarées plus bas
  const { width } = place.map;
  const [rect] = place.map.locks?.v10?.rects ?? [];
  if (rect === undefined) throw new Error('emprise de v10 absente');
  const others = new Set(Object.keys(place.map.locks ?? {}).filter((id) => id !== 'v10'));
  const at = (x: number, y: number): number => y * width + x;
  const box = { x0: 340, y0: 14, x1: 370, y1: 48 };
  const lawn = at(358, 33);

  /** Remplissage depuis la pelouse, limité au cadre autour de l'édicule. */
  function localWalk(open: ReadonlySet<string>): Set<number> {
    const cells = blockedCells(content, aubrune, open);
    const seen = new Set<number>([lawn]);
    const queue = [lawn];
    for (const i of queue) {
      const x = i % width;
      const y = (i - x) / width;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < box.x0 || nx > box.x1 || ny < box.y0 || ny > box.y1) continue;
        const j = at(nx, ny);
        if (cells[j] === 1 || seen.has(j)) continue;
        seen.add(j);
        queue.push(j);
      }
    }
    return seen;
  }

  it('la pelouse est un recoin praticable du côté du tunnel, bornée par le muret et le talus', () => {
    const cells = blockedCells(content, place, others);
    const shut: string[] = [];
    for (let y = 32; y < 35; y++)
      for (let x = 357; x < 360; x++)
        if (cells[at(x, y)] === 1) shut.push(`${String(x)},${String(y)}`);
    expect(shut).toEqual([]);
    for (let y = 32; y < 37; y++) expect(['muret', y, cells[at(356, y)]]).toEqual(['muret', y, 1]);
    for (let x = 357; x < 360; x++) expect(['talus', x, cells[at(x, 35)]]).toEqual(['talus', x, 1]);
    // On y entre depuis la cour de l'édicule, côté tunnel.
    expect(localWalk(others).has(at(rect.x + 2, rect.y + 1))).toBe(true);
  });

  it('fermé, rien à l’ouest de l’édicule ni dans l’escalier; levé, par la baie seulement', () => {
    const closed = localWalk(others);
    const west = [...closed]
      .filter((i) => i % width <= rect.x)
      .map((i) => `${String(i % width)},${String(Math.floor(i / width))}`);
    expect(west).toEqual([]);
    const opened = localWalk(new Set([...others, 'v10']));
    expect(opened.has(at(rect.x - 2, rect.y + 1))).toBe(true);
    // Levé, la colonne de l'édicule ne se traverse que dans l'emprise de la baie.
    const crossing = [...opened]
      .filter((i) => i % width === rect.x)
      .map((i) => Math.floor(i / width))
      .filter((y) => y < rect.y || y >= rect.y + rect.h);
    expect(crossing).toEqual([]);
  });

  it('KU01: levé, l’édicule s’efface devant qui débouche de l’escalier; fermé, jamais', () => {
    const { volumes } = describePlace(content, place, [], undefined, false);
    const object = place.map.locks?.v10?.look?.sites[0]?.object ?? '';
    const occlusion = new Occlusion();
    for (const v of volumes)
      if (v.occludes && (v.id === openVolumeId(object) || v.id === object)) occlusion.add(boxOf(v));
    // Caméra par défaut: au sud-ouest, à 35 degrés.
    const toCamera = { x: -0.58, y: 0.57, z: 0.58 };
    for (let i = 0; i < 5; i++) occlusion.update(1, [{ x: 358.4, y: 0, z: 30.5 }], toCamera);
    expect(occlusion.isHidden(openVolumeId(object))).toBe(true);
    expect(volumes.find((v) => v.id === object)?.occludes).toBe(false);
    // KX04, KY04: s'effacent aussi les planches du moulin; grilles et perche restent pleines.
    const restes = [...locksOf(place)].flatMap(([id, l]) =>
      (l.look?.sites ?? []).map((s) => ({ id, volume: openVolumeId(s.object) })),
    );
    const effaces = restes.filter(({ volume }) =>
      volumes.some((v) => v.id === volume && v.occludes),
    );
    expect([...new Set(effaces.map(({ id: lock }) => lock))].sort()).toEqual(['v10', 'v4']);
    // KB01: pied par pied, le portillon de la berge (son propre modèle) reste plein.
    expect(effaces.map(({ volume }) => volume).sort()).toEqual([
      openVolumeId('verrou-v10'),
      openVolumeId('verrou-v4'),
    ]);
  });

  it('un pied qui a son propre modèle s’efface si le plan l’écrit pour lui, sinon jamais', () => {
    const v4 = place.map.locks?.v4;
    const look = v4?.look;
    const wicket = look?.sites.find((site) => site.model !== undefined);
    if (v4 === undefined || look === undefined || wicket === undefined) throw new Error('V4');
    const fadesOf = (sites: typeof look.sites): boolean | undefined =>
      lockVolumes({
        ...place,
        map: { ...place.map, locks: { v4: { ...v4, look: { ...look, sites } } } },
      }).volumes.find((v) => v.id === openVolumeId(wicket.object))?.occludes;
    expect(fadesOf(look.sites)).toBe(false);
    expect(
      fadesOf(look.sites.map((s) => (s === wicket ? { ...s, fades: true as const } : s))),
    ).toBe(true);
  });
});
