// La friche du tunnel tient ce que son plan écrit (KJ01, KJ02, KJ03, KJ07), et une tache de sol au
// contour libre se peint sans déborder.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../src/rendu/camera';
import { INK_SETTINGS } from '../src/rendu/encre/reglages';
import { RENDER_SETTINGS } from '../src/rendu/reglages';
import { aimOf } from '../src/simulation/briques/visee';
import { trianglesDe, type Sommet } from './aides-glb';
import { act, wait } from './aides-l3';
import { put } from './aides-noyau';
import { aubruneAt, aubruneContent } from './aides-suites-aubrune';

/** La caméra du jeu (style encré), telle que `gameCameraSettings` la donne au moteur. */
const CAMERA = { ...RENDER_SETTINGS.camera, ...INK_SETTINGS.camera };
const content = aubruneContent();
const place = content.places.aubrune;
if (place === undefined) throw new Error('Aubrune absente');
const { map } = place;
const objet = (id: string): (typeof map.objects)[number] => {
  const o = map.objects.find((m) => m.id === id);
  if (o === undefined) throw new Error(`${id} absent`);
  return o;
};
/** Distance d'un point à l'axe de la ligne. */
function axe(x: number, y: number): number {
  const points = map.rails?.find((r) => r.id === 'ligne')?.points ?? [];
  const cotes = points.slice(1).map(([bx, by], i) => {
    const [ax, ay] = points[i] ?? [bx, by];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long));
    return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
  });
  return Math.min(...cotes);
}
const brute = JSON.parse(
  readFileSync(new URL('../donnees/lieux/aubrune/carte.json', import.meta.url), 'utf8'),
) as { width: number; terrain: { legend: string[]; runs: number[] } };
const cases = ((): number[] => {
  const { runs } = brute.terrain;
  return Array.from({ length: runs.length / 2 }, (_, i) =>
    Array<number>(runs[2 * i + 1] ?? 0).fill(runs[2 * i] ?? 0),
  ).flat();
})();
const sol = (x: number, y: number): string | undefined =>
  brute.terrain.legend[cases[Math.floor(y) * brute.width + Math.floor(x)] ?? -1];

/** Les sommets d'une matière d'un modèle livré, dans son repère. */
const sommets = (modele: string, matiere: string): Sommet[] =>
  (trianglesDe('aubrune-mobilier.glb', modele).get(matiere) ?? []).flat();

describe('la friche du tunnel', () => {
  it('KJ01: la halte des poseurs est à 6 m de l’axe, le brasero entre le banc et la voie', () => {
    const banc = objet('poseurs-banc');
    const brasero = objet('poseurs-brasero');
    expect(Math.abs(axe(banc.x, banc.y) - 6)).toBeLessThan(0.5);
    expect(axe(brasero.x, brasero.y)).toBeLessThan(axe(banc.x, banc.y));
  });

  it('KJ02: la planche du cantonnier donne une chose, et une seule, à chaque saison', () => {
    const butin = content.resources['planche-du-cantonnier']?.loot ?? [];
    for (const saison of ['spring', 'summer', 'autumn', 'winter'] as const)
      expect(butin.filter((l) => l.seasons.includes(saison))).toHaveLength(1);
  });

  it('KJ03: ce qui se cueille ne ressemble à aucun meuble inerte', () => {
    const planche = content.props['planche-du-cantonnier'];
    const pareils = Object.values(content.props).filter((p) => p.model === planche?.model);
    expect(pareils.map((p) => p.id)).toEqual(['planche-du-cantonnier']);
  });

  it('KL05: ce qui repousse dans la planche sort de sa terre, à chaque saison', () => {
    const modeles = (
      JSON.parse(
        readFileSync(new URL('../assets/commun/decors/decors.json', import.meta.url), 'utf8'),
      ) as { models: Record<string, { jitter?: { scale: number[] }; states?: object }> }
    ).models;
    const touffe = content.props['planche-du-cantonnier']?.model ?? 'aucun';
    // La terre plate: son plus haut point dans un coin (les restes de rangs montent plus haut).
    const terre = (trianglesDe('aubrune-meubles.glb', 'bordered-bed').get('terre') ?? []).flat();
    const plate = Math.max(...terre.filter(([x, , z]) => x > 1.47 && z > 0.97).map(([, y]) => y));
    expect(plate).toBeGreaterThan(0.035);
    // Le rendu réduit la touffe au tirage: on juge la plus petite.
    const petite = Math.min(...(modeles[touffe]?.jitter?.scale ?? [1]));
    const saisons = Object.values(modeles[touffe]?.states ?? {}) as string[];
    expect(saisons).toHaveLength(4);
    for (const modele of [touffe, ...saisons]) {
      const matieres = trianglesDe('aubrune-recoltes.glb', modele);
      const plante = ['tige', 'fleur'].flatMap((m) => matieres.get(m) ?? []);
      const hauts = plante.map((t) => Math.max(...t.map(([, y]) => y)) * petite);
      const enfouies = hauts.filter((y) => y < plate + 0.03).length;
      expect(hauts.length, modele).toBeGreaterThan(0);
      expect(enfouies, `${modele}: feuilles ou fleurs sous la terre`).toBe(0);
    }
  });

  it('GN04: les mûres tiennent dans 4 cm de rayon, assez nombreuses pour se voir de loin', () => {
    const { models } = JSON.parse(
      readFileSync(new URL('../assets/commun/decors/decors.json', import.meta.url), 'utf8'),
    ) as { models: Record<string, { jitter?: { scale: number[] } }> };
    for (const modele of ['bramble', 'bramble-b']) {
      const fruits = trianglesDe('aubrune-recoltes.glb', modele).get('fruit') ?? [];
      // Une mûre: huit faces (un octaèdre), agrandie par l'écart de pose.
      const grand = Math.max(...(models[modele]?.jitter?.scale ?? [1]));
      const nombre = fruits.length / 8;
      expect(nombre, modele).toBeGreaterThanOrEqual(24);
      for (let i = 0; i < nombre; i++) {
        const xs = fruits.slice(i * 8, i * 8 + 8).flat();
        const larges = [0, 1, 2].map((axe) => {
          const c = xs.map((s) => s[axe] ?? 0);
          return Math.max(...c) - Math.min(...c);
        });
        expect((Math.max(...larges) / 2) * grand, `${modele}, mûre ${String(i)}`).toBeLessThan(
          0.045,
        );
      }
    }
  });

  it('GN03: aucun rideau de saule ne pend à moins de 2 m au-dessus d’un chemin', () => {
    const saules = map.objects.filter((o) => o.type === 'saule');
    expect(saules).toHaveLength(3);
    const { models } = JSON.parse(
      readFileSync(new URL('../assets/commun/decors/decors.json', import.meta.url), 'utf8'),
    ) as { models: Record<string, { jitter?: { yaw: boolean; scale: number[] } }> };
    const ecart = models['willow-tree']?.jitter;
    // Le côté du chemin est connu: l'arbre ne tourne pas au tirage.
    expect(ecart?.yaw).toBe(false);
    const feuilles = (
      trianglesDe('aubrune-arbres.glb', 'willow-tree').get('feuillage') ?? []
    ).flat();
    let longs = 0;
    for (const s of saules) {
      expect(s.rotation).toBe(0);
      for (const taille of ecart?.scale ?? [1])
        for (const [x, y, z] of feuilles) {
          if (y * taille >= 2) continue;
          longs += 1;
          const dessous = sol(s.x + x * taille, s.y + z * taille);
          expect(dessous, `${s.id}, ${x.toFixed(1)}; ${z.toFixed(1)}`).not.toMatch(
            /chemin|sentier|route|rue/,
          );
        }
    }
    // Côté eau, ils retombent toujours.
    expect(longs).toBeGreaterThan(20);
  });

  it('KJ07: le jardin est en terre bêchée, bordé des quatre côtés, le tonneau sous l’égout du toit', () => {
    for (const x of [325.5, 326.5, 327.5])
      for (const y of [81.5, 82.5]) expect(sol(x, y)).toBe('potager');
    // Une planche d'une pièce, posée sur la terre bêchée; sa terre atteint les quatre bords et les coins.
    const planche = objet('jardin-planche');
    const taille = content.props[planche.type]?.size ?? { w: 0, h: 0 };
    expect([planche.x, planche.y, planche.rotation, taille.w, taille.h]).toEqual([
      326.5, 82, 0, 3, 2,
    ]);
    const matieres = trianglesDe(
      'aubrune-meubles.glb',
      content.props[planche.type]?.model ?? 'aucun',
    );
    const terre = (matieres.get('terre') ?? []).flat();
    // La terre plate, relevée dans un coin: les restes de rangs montent plus haut (VP07).
    const coin = terre.filter(([x, , z]) => x > 1.5 - 0.03 && z > 1 - 0.03);
    const dessus = Math.max(...coin.map(([, y]) => y));
    // Au-dessus du bourrelet que le rendu donne au bord d'un sol (`reglages-relief.ts`).
    expect(dessus).toBeGreaterThan(0.035);
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const)
      expect(
        terre.some(([x, y, z]) => y === dessus && x * sx > 1.5 - 0.03 && z * sz > 1 - 0.03),
        `coin ${String(sx)}, ${String(sz)}`,
      ).toBe(true);
    // Rien de la terre ne dépasse les bordures.
    expect(Math.max(...terre.map(([, y]) => y))).toBeLessThan(0.15);
    // Les bordures (2,4 cm) touchent la terre: pas de jour entre les deux.
    const bois = (matieres.get('bois') ?? []).flat();
    expect(Math.max(...bois.map(([x]) => x))).toBeCloseTo(1.5, 2);
    expect(Math.max(...bois.map(([, , z]) => z))).toBeCloseTo(1, 2);
    // Ce qui y est planté y tient.
    for (const id of ['jardin-epouvantail', 'jardin-beche-plantee', 'jardin-planche-1']) {
      const o = objet(id);
      expect(Math.abs(o.x - planche.x), id).toBeLessThan(1.3);
      expect(Math.abs(o.y - planche.y), id).toBeLessThan(0.8);
    }
    // KL04: comparé aux modèles livrés. Le bec de la gouttière tombe dans l'ouverture du tonneau
    // (25 cm de rayon en haut), sous le toit, et son ventre ne touche pas la façade.
    const [tonneau, guerite] = [objet('jardin-tonneau'), objet('guerite-du-cantonnier')];
    const loin = (s: Sommet): number =>
      Math.hypot(guerite.x + s[0] - tonneau.x, guerite.y + s[2] - tonneau.y);
    const corps = sommets('water-barrel', 'bois');
    // Même fût que le tonneau fermé, qui reste posé à la ferme et au moulin.
    const ferme = sommets('barrel', 'bois').filter(([, y]) => y > 0.83);
    expect(Math.max(...ferme.map(([x, , z]) => Math.hypot(x, z)))).toBeCloseTo(0.25, 1);
    const haut = Math.max(...corps.map(([, y]) => y));
    const ouverture = Math.max(
      ...corps.filter(([, y]) => y > haut - 0.02).map(([x, , z]) => Math.hypot(x, z)),
    );
    expect(ouverture).toBeCloseTo(0.25, 1);
    const metal = sommets('lineman-hut', 'metal').filter(([x]) => x > 1 && x < 1.2);
    const bas = Math.min(...metal.filter(([, y]) => y > haut).map(([, y]) => y));
    const bec = metal.filter(([, y]) => y >= bas && y < bas + 0.05);
    expect(bec.length).toBeGreaterThan(0);
    for (const s of bec) expect(loin(s)).toBeLessThan(ouverture);
    // PN01: dans l'eau, en deçà du bord des douelles.
    const dedans = Math.min(
      ...corps.filter(([, y]) => y > haut - 0.02).map(([x, , z]) => Math.hypot(x, z)),
    );
    for (const s of bec) expect(loin(s)).toBeLessThan(dedans);
    const rayon = Math.max(...corps.map(([x, , z]) => Math.hypot(x, z)));
    const facade = sommets('lineman-hut', 'moellon').filter(([x]) => x > 0.9);
    for (const [x, , z] of facade) {
      expect(guerite.y + z).toBeLessThan(tonneau.y - Math.min(rayon, 0.3) + 0.01);
      expect(loin([x, 0, z])).toBeGreaterThan(rayon);
    }
    const toit = Math.max(...sommets('lineman-hut', 'tuile').map(([x]) => x));
    expect(tonneau.x + rayon).toBeLessThanOrEqual(guerite.x + toit);
  });

  it('PN01: les cinq tonneaux d’eau sont ouverts, les autres fermés', () => {
    /** Le fond vu de dessus au centre du tonneau, sous son bord (m). */
    const creux = (type: string): number => {
      const modele = content.props[type]?.model ?? '';
      const faces = [...trianglesDe('aubrune-mobilier.glb', modele).values()].flat();
      const bord = Math.max(...faces.flat().map(([, y]) => y));
      const dessus = faces.flatMap((t) => {
        const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = t;
        const aire = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(aire) < 1e-9) return [];
        const u = ((bx - 0.003) * (cz - 0.002) - (cx - 0.003) * (bz - 0.002)) / aire;
        const v = ((cx - 0.003) * (az - 0.002) - (ax - 0.003) * (cz - 0.002)) / aire;
        return u >= 0 && v >= 0 && u + v <= 1 ? [u * ay + v * by + (1 - u - v) * cy] : [];
      });
      return bord - Math.max(...dessus);
    };
    expect(creux('tonneau-d-eau')).toBeGreaterThan(0.05);
    expect(creux('tonneau-d-eau')).toBeLessThan(0.15);
    expect(creux('tonneau')).toBeLessThan(0.005);
    // Le dehors et les intérieurs.
    const de = (type: string): string[] =>
      map.objects
        .filter((o) => o.type === type)
        .map((o) => o.id)
        .sort();
    expect(de('tonneau-d-eau')).toEqual([
      'forge-tonneau',
      'jardin-tonneau',
      'poseurs-tonneau',
      'tonneau-cheminots',
      'tonneau-lucie',
    ]);
    expect(de('tonneau')).toHaveLength(4);
  });

  it('l’herbe garde son contour libre et s’arrête avant le bord de la carte', () => {
    expect([sol(370, 82), sol(363.5, 78.5), sol(320, 72)]).toEqual([
      'friche',
      'friche-rocheuse',
      'friche',
    ]);
    // KL02: un coteau boisé ferme le bord est, assez épais pour que la vue la plus
    // large, tournée vers l'est depuis le bord de la friche, n'atteigne pas le bout de la carte (KS01). De
    // biais (lacet de 45 ou 135 degrés), à 28 m, un coin de l'image le dépasse encore: derrière les arbres au sud, à nu
    // au nord (y 67: pelouse, arête et ciel), en attendant que le rendu y sème le bois.
    const plein = (x: number, y: number): boolean =>
      map.blocked.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    for (let y = 62; y < 100; y++)
      for (let x = 373; x < 384; x++)
        expect([sol(x, y), plein(x, y)], `${String(x)}; ${String(y)}`).toEqual(['hors-jeu', true]);
  });

  it.each([
    ['guerite-du-cantonnier', 'Lire la plaque'],
    ['signal-carre', 'Lire la plaque'],
    ['friche-lorry', 'Lire la plaque'],
    ['fond-essieu', 'Regarder'],
    ['poseurs-cabane', 'Lire la porte'],
  ])('KL01: %s se lit à la touche, sans rien rapporter', (id, verbe) => {
    const sim = aubruneAt(content, {});
    const { story } = sim.world.common;
    if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
    sim.world.minutes = 720;
    const o = objet(id);
    const autour = [...Array(16).keys()].flatMap((k) =>
      [1.4, 1.8, 2.2, 2.6].map((r) => [(k * Math.PI) / 8, r] as const),
    );
    const vise = autour.some(([a, r]) => {
      put(sim, 0, o.x + r * Math.cos(a), o.y + r * Math.sin(a), a + Math.PI);
      return aimOf(sim, 0)?.id === id;
    });
    expect(vise).toBe(true);
    expect(aimOf(sim, 0)?.verb).toBe(verbe);
    const avant = structuredClone(sim.world.players[0].toolbar);
    const argent = sim.world.players[0].money;
    act(sim, 0, { type: 'act', target: id });
    const lus = act(sim, 0).concat(wait(sim, 2));
    expect(lus.filter((e) => e.type === 'refused')).toEqual([]);
    expect(sim.world.players[0].toolbar).toEqual(avant);
    expect(sim.world.players[0].money).toBe(argent);
  });

  it('KL03, KL07: le lorry est au bord de la voie, ses roues à l’écartement des rails', () => {
    const lorry = objet('friche-lorry');
    expect(axe(lorry.x, lorry.y)).toBeLessThan(6);
    // Le milieu de chaque roue, lu dans le modèle: 1,44 m d'un rail à l'autre.
    const roues = sommets('ballast-trolley', 'metal').filter(([x, y]) => x < 0 && y < 0.05);
    const cote = (signe: 1 | -1): number => {
      const z = roues.map((v) => v[2]).filter((v) => v * signe > 0);
      return (Math.min(...z) + Math.max(...z)) / 2;
    };
    expect(cote(1) - cote(-1)).toBeCloseTo(1.44, 2);
  });

  it.each([
    ['friche-banc-signal', 1],
    ['friche-banc-tunnel', 3],
    ['poseurs-banc', 3],
  ] as const)('%s: assis, on voit les rails', (id, quart) => {
    const banc = objet(id);
    expect(banc.rotation).toBe(quart);
    // Droit devant, dans le cadre de jeu (14 m de large): 5 m vers le haut ou le bas de l'image.
    const sens = quart === 1 ? 1 : -1;
    const devant = [...Array(8).keys()].map((k) => axe(banc.x + sens * (k + 1), banc.y));
    expect(Math.min(...devant)).toBeLessThan(0.75);
  });

  it('KS02: la plaque de la guérite dit la consigne que lit la scène', () => {
    const [plaque] = content.props['guerite-du-cantonnier']?.bricks ?? [];
    const texte = plaque?.brick === 'read' ? (plaque.texts[0] ?? '') : '';
    const consigne = /« .* »/.exec(texte)?.[0] ?? 'aucune';
    const dites =
      place.scenes['la-guerite']?.beats.map((b) => (b.do === 'say' ? b.text : '')) ?? [];
    expect(dites.some((d) => d.includes(consigne))).toBe(true);
  });

  it('QC04: le repère des fouilles est à portée de la fouille', () => {
    const fouille = objet('fouille-courbe');
    const repere = map.interests?.['fouille-est'];
    if (repere === undefined) throw new Error('repère absent');
    expect(Math.hypot(repere.x - fouille.x, repere.y - fouille.y)).toBeLessThan(2);
  });

  it('PN07: la fouille et son repère tiennent au même nœud, le plus proche des deux', () => {
    const plan = JSON.parse(
      readFileSync(new URL('../donnees/lieux/aubrune/plan.json', import.meta.url), 'utf8'),
    ) as unknown;
    const noeuds: Record<string, unknown> = {};
    const lit = (v: unknown): void => {
      if (typeof v !== 'object' || v === null) return;
      if ('id' in v && 'noeud' in v && typeof v.id === 'string') noeuds[v.id] = v.noeud;
      for (const enfant of Object.values(v)) lit(enfant);
    };
    lit(plan);
    expect(noeuds['fouille-courbe']).toBe('te4');
    expect(noeuds.fouille_est).toBe(noeuds['fouille-courbe']);
  });

  it('PN05: la pierre à ramasser à l’ouest est dans l’herbe, loin des autres pierres', () => {
    const caillou = objet('ouest-caillou');
    expect(sol(caillou.x, caillou.y)).toBe('friche');
    for (const o of map.objects)
      if (o.id !== caillou.id && ['rocher', 'caillou'].includes(o.type))
        expect(Math.hypot(o.x - caillou.x, o.y - caillou.y), o.id).toBeGreaterThan(3);
  });

  it('PN06: le bois mort de l’ouest est contre la lisière', () => {
    const bois = objet('ouest-branches');
    const bord = map.blocked.map((r) =>
      Math.hypot(
        Math.max(r.x - bois.x, 0, bois.x - r.x - r.w),
        Math.max(r.y - bois.y, 0, bois.y - r.y - r.h),
      ),
    );
    expect(Math.min(...bord)).toBeLessThan(1.5);
  });

  it('KS04: l’essieu a une roue au sol et l’autre en l’air', () => {
    const roue = (signe: 1 | -1): number =>
      Math.min(
        ...sommets('lost-axle', 'metal')
          .filter(([x]) => x * signe > 0.55)
          .map(([, y]) => y),
      );
    expect(roue(-1)).toBeLessThan(0.03);
    expect(roue(1)).toBeGreaterThan(0.15);
  });

  it('KS05: ce que l’on dit lire sur une plaque ou une porte est écrit sur le modèle', () => {
    // Peint à plat: des traits d'une matière et d'une hauteur données, tournés vers celui qui lit.
    const signes = (modele: string, matiere: string, bas: number, sommet: number): number =>
      (trianglesDe('aubrune-mobilier.glb', modele).get(matiere) ?? []).filter((t) =>
        t.every(([, y]) => y > bas && y < sommet),
      ).length;
    expect(signes('square-signal', 'metal', 1.08, 1.73)).toBeGreaterThan(80);
    expect(signes('ballast-trolley', 'pierre', 0.45, 0.452)).toBeGreaterThan(5);
    expect(signes('platelayers-shed', 'etoffe', 0.5, 1.3)).toBeGreaterThan(10);
  });

  it('KS06: la porte de la cabane donne sur le lorry et les traverses', () => {
    const cabane = objet('poseurs-cabane');
    // Quart de tour 3: la façade regarde l'ouest.
    expect(cabane.rotation).toBe(3);
    for (const id of ['friche-lorry', 'fond-traverses']) expect(objet(id).x).toBeLessThan(cabane.x);
  });

  it('QC01: dans chaque quart, à chaque saison, 45 % au plus des cadres n’ont rien à faire', () => {
    const donne = (type: string, saison: string): boolean =>
      content.props[type]?.bricks.some(
        (b) =>
          b.brick !== 'harvest' ||
          content.resources[b.resource]?.loot.some(
            (l) => l.seasons.length === 0 || (l.seasons as readonly string[]).includes(saison),
          ) === true,
      ) === true;
    const plein = (x: number, y: number): boolean =>
      map.blocked.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    // Les cases où l'on marche, coupées en quatre au jardin et au signal.
    const quarts = new Map<string, [number, number][]>();
    for (let x = 310; x < 373; x++)
      for (let y = 57; y < 101; y++) {
        if (!['friche', 'friche-rocheuse', 'potager'].includes(sol(x, y) ?? '') || plein(x, y))
          continue;
        const quart = `${y < 80 ? 'nord' : 'sud'}-${x < 341 ? 'ouest' : 'est'}`;
        quarts.set(quart, [...(quarts.get(quart) ?? []), [x + 0.5, y + 0.5]]);
      }
    expect(quarts.size).toBe(4);
    const biais = Math.SQRT1_2;
    for (const saison of ['spring', 'summer', 'autumn', 'winter']) {
      const buts = map.objects.filter((o) => donne(o.type, saison));
      // Un cadre de jeu de 14 m, tourné de 45 degrés, centré sur le joueur.
      const vide = ([x, y]: [number, number]): boolean =>
        !buts.some((o) => {
          const [dx, dy] = [o.x - x, o.y - y];
          return Math.abs(dx + dy) * biais <= 7 && Math.abs(dx - dy) * biais <= 5.14;
        });
      for (const [quart, cases] of quarts)
        expect(cases.filter(vide).length / cases.length, `${quart}, ${saison}`).toBeLessThanOrEqual(
          0.45,
        );
    }
  });

  /** Part des cadres sans rien, par quart: `largeur` m de vue, tournée de `lacet` degrés. */
  function vides(
    buts: readonly { x: number; y: number }[],
    largeur: number,
    lacet: number,
  ): Record<string, number> {
    const [cos, sin] = [Math.cos((lacet * Math.PI) / 180), Math.sin((lacet * Math.PI) / 180)];
    const compte: Record<string, [number, number]> = {};
    for (let x = 310; x < 373; x++)
      for (let y = 57; y < 101; y++) {
        if (!['friche', 'friche-rocheuse', 'potager'].includes(sol(x, y) ?? '')) continue;
        if (map.blocked.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h))
          continue;
        const quart = `${y < 80 ? 'nord' : 'sud'}-${x < 341 ? 'ouest' : 'est'}`;
        const vu = buts.some((o) => {
          const [dx, dy] = [o.x - x - 0.5, o.y - y - 0.5];
          return (
            Math.abs(dx * cos + dy * sin) <= largeur / 2 &&
            Math.abs(dx * sin - dy * cos) <= (largeur / 2) * (5.14 / 7)
          );
        });
        const [vide, tout] = compte[quart] ?? [0, 0];
        compte[quart] = [vide + (vu ? 0 : 1), tout + 1];
      }
    return Object.fromEntries(Object.entries(compte).map(([q, [vide, tout]]) => [q, vide / tout]));
  }

  it.each([45, 90, 135])(
    'PN02: tout ramassé, au zoom de départ, le nord-ouest garde une raison d’y aller (lacet %i)',
    (lacet) => {
      // Ce qui reste une fois tout pris: s'asseoir, lire.
      const permanents = map.objects.filter((o) =>
        content.props[o.type]?.bricks.some((b) => b.brick !== 'harvest'),
      );
      const parts = vides(permanents, CAMERA.defaultWidth, lacet);
      // Cible à part de QC01. Le sud-est (58 % au pire) est une limite écrite au plan, section 21.
      expect(parts['nord-ouest']).toBeLessThanOrEqual(0.45);
    },
  );

  it('PN02: le banc de l’ouest fait face au jardin du cantonnier', () => {
    const banc = objet('ouest-banc');
    const jardin = objet('jardin-epouvantail');
    expect(banc.rotation).toBe(0);
    expect(jardin.y - banc.y).toBeGreaterThan(5);
    expect(Math.abs(jardin.x - banc.x)).toBeLessThan(1);
  });

  it.each([45, 90, 135])(
    'QJ04: assis à chaque place de ce banc, au zoom de départ, on voit le jardin (lacet %i)',
    (lacet) => {
      const banc = objet('ouest-banc');
      const fiche = content.props[banc.type];
      const places = fiche?.bricks.find((b) => b.brick === 'sit')?.seats ?? 0;
      expect(places).toBe(2);
      // La vraie caméra: sa plongée, et le point visé à hauteur de poitrine.
      const rig = new CameraRig(CAMERA);
      rig.set(lacet, CAMERA.defaultWidth);
      const { yaw, pitch, width } = rig.pose();
      const jardin = objet('jardin-planche');
      const { w, h } = content.props[jardin.type]?.size ?? { w: 0, h: 0 };
      for (let place = 0; place < places; place++) {
        const x = banc.x + ((place + 0.5) / places - 0.5) * (fiche?.size.w ?? 0);
        let vus = 0;
        for (let i = 0; i <= 12; i++)
          for (let j = 0; j <= 8; j++) {
            const dx = jardin.x + (i / 12 - 0.5) * w - x;
            const dy = jardin.y + (j / 8 - 0.5) * h - banc.y;
            const cote = dx * Math.cos(yaw) + dy * Math.sin(yaw);
            const loin = dx * Math.sin(yaw) - dy * Math.cos(yaw);
            const haut = loin * Math.sin(pitch) - CAMERA.focusHeight * Math.cos(pitch);
            // L'écran du PC de référence: 16/9.
            if (Math.abs(cote) <= width / 2 && Math.abs(haut) <= (width / 2) * (9 / 16)) vus++;
          }
        expect(vus / (13 * 9), `place ${String(place)}`).toBeGreaterThan(0.85);
      }
    },
  );

  it('KS08: au sud-est, il y a de quoi faire à chaque saison', () => {
    const donne = (type: string, saison: string): boolean =>
      content.props[type]?.bricks.some(
        (b) =>
          b.brick !== 'harvest' ||
          content.resources[b.resource]?.loot.some(
            (l) => l.seasons.length === 0 || (l.seasons as readonly string[]).includes(saison),
          ) === true,
      ) === true;
    for (const saison of ['spring', 'summer', 'autumn', 'winter'])
      expect(
        map.objects.filter((o) => o.x > 360 && o.y > 80 && o.y < 100 && donne(o.type, saison))
          .length,
        saison,
      ).toBeGreaterThan(1);
  });
});
