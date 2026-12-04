// L'Atelier, outil A3: l'édition. Les places dites en relations (résolues en coordonnées), le
// porteur qui emmène ce qu'il porte, la traduction des opérations de la page vers la source du
// plan (et la parité avec ce que la chaîne fabrique), les places possibles, le point d'appel du
// contrôle de cohérence. Le bout en bout (Chromium, écriture, retour au dépôt intact):
// `pnpm atelier:essai`.
import { describe, expect, it } from 'vitest';
import { enregistrerOperations, traduire } from '../outils/atelier/enregistrement';
import { lancerControle, type ControleCoherence } from '../outils/atelier/controle';
import { controleAtelier } from '../outils/atelier/controle-coherence';
import { fabriquer } from '../outils/lieu/chaine';
import { appliquerOperations } from '../outils/lieu/operations';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import { applyOperations, piecesOf, relationScene, resolveSpace } from '../src/atelier/donnees';
import { buildWorld, DEFAULT_MOMENT } from '../src/atelier/monde';
import { findPlaces } from '../src/atelier/places';
import { cardinalOf, resolvePlacement, type RelationScene } from '../src/atelier/relations';
import type { SourceOperation } from '../src/atelier/types';
import { loadContent } from '../src/donnees/charger';
import type { PropDef } from '../src/donnees/schemas/meuble';
import { defaultPlayerLook } from '../src/rendu/personnages/apparence';
import { gameDataFiles } from './aides';

const base = gameDataFiles();
const content = loadContent(base);
const ROOM = 'cafe';
const FILE = `lieux/aubrune/interieurs/${ROOM}.json`;

function prop(id: string): PropDef {
  const def = content.props[id];
  if (def === undefined) throw new Error(`fiche absente: ${id}`);
  return def;
}

/** Une pièce de 6 m sur 4 à l'origine (10, 20), une table de 1 x 2 contre le mur ouest. */
function scene(): RelationScene {
  return {
    room: { x0: 10, y0: 20, x1: 16, y1: 24 },
    indoor: true,
    pieces: [{ nom: 'coin', box: { x0: 13, y0: 20, x1: 16, y1: 22 } }],
    objects: [
      {
        id: 'table',
        type: 'table-a-manger',
        x: 10.5,
        y: 22,
        rotation: 1,
        def: prop('table-a-manger'),
      },
    ],
    origin: { x: 10, y: 20 },
  };
}

describe('atelier: places dites en relations', () => {
  const chair = { id: 'chaise', def: prop('chaise') };

  it('contre un mur: le dos touche le mur, au milieu ou à la distance dite', () => {
    const middle = resolvePlacement(scene(), chair, { contreMur: 'nord' });
    // Milieu d'un mur de 6 m: x = 13, les bords de la chaise tombent sur la demi-case.
    expect(middle).toMatchObject({ x: 13, y: 20.5, rotation: 0 });
    const along = resolvePlacement(scene(), chair, { contreMur: 'est', leLong: 1.5 });
    expect(along).toMatchObject({ x: 15.5, y: 21.5, rotation: 3 });
    expect(along.explication.join(' ')).toMatch(/dos au mur est/);
  });

  it('à côté d’un meuble, tourné vers lui, puis décalé', () => {
    const r = resolvePlacement(scene(), chair, { aCoteDe: 'table', cote: 'est', faceA: 'table' });
    expect(r).toMatchObject({ x: 11.5, y: 22, rotation: 3 });
    // La demi-case aimante une chaise de 1 x 1 sur une case entière (bords sur la grille).
    const shifted = resolvePlacement(scene(), chair, {
      aCoteDe: 'table',
      cote: 'est',
      ecart: 1,
      decaler: { vers: 'sud', m: 0.5 },
    });
    expect(shifted).toMatchObject({ x: 12.5, y: 22.5 });
    expect(shifted.alertes).toEqual([]);
  });

  it('les côtés relatifs suivent la façade du voisin; un coin de pièce; un chevauchement se dit', () => {
    // Façade à l'est (rotation 1): devant est à l'est, sa gauche au nord.
    expect(cardinalOf('devant', 1)).toBe('est');
    expect(cardinalOf('gauche', 1)).toBe('nord');
    expect(cardinalOf('gauche', 0)).toBe('est');
    const corner = resolvePlacement(scene(), chair, { piece: 'coin', coin: 'nord-est' });
    expect(corner).toMatchObject({ x: 15.5, y: 20.5 });
    const over = resolvePlacement(
      scene(),
      { ...chair, start: { x: 10.5, y: 22, rotation: 0 }, given: true },
      {
        aimanter: false,
      },
    );
    expect(over.alertes.join(' ')).toMatch(/chevauche table/);
    expect(() => resolvePlacement(scene(), chair, { aCoteDe: 'inconnu' })).toThrow(/inconnu/);
    expect(() => resolvePlacement(scene(), chair, {})).toThrow(/où \?/);
  });

  it('dans le café: une chaise posée par relation, coordonnées dans le repère de la pièce', () => {
    const space = resolveSpace(content, ROOM);
    expect(piecesOf(base, space).map((p) => p.nom)).toContain('salle');
    const result = applyOperations(base, base, content, space, [
      {
        op: 'poser',
        id: 'essai-chaise',
        type: 'chaise',
        pourquoi: 'essai',
        place: { aCoteDe: 'cafe-plan', cote: 'est', contreMur: 'nord' },
      },
    ]);
    expect(result.resolutions[0]).toMatchObject({
      id: 'essai-chaise',
      x: 3.5,
      y: 0.5,
      rotation: 0,
    });
    expect(result.applied[0]).toMatchObject({
      op: 'poser',
      fichier: FILE,
      objet: { x: 3.5, y: 0.5 },
    });
  });
});

describe('atelier: de la page à la source du plan', () => {
  const plan = lirePlan(dossierPlan('aubrune'));
  const ctx = chargerContexte('aubrune');
  const space = resolveSpace(content, ROOM);
  const table = plan.interieurs[ROOM]?.meubles.find((m) => m.id === 'cafe-table-1');
  const carried = plan.interieurs[ROOM]?.meubles.filter((m) => m.on === 'cafe-table-1') ?? [];

  it('un porteur déplacé et tourné emmène ce qu’il porte, comme le plan le fait', async () => {
    expect(table).toBeDefined();
    expect(carried.length).toBeGreaterThan(0);
    const page = applyOperations(base, base, content, space, [
      { op: 'deplacer', id: 'cafe-table-1', dx: 0, dy: 0.5, rotation: 3 },
    ]);
    const translated = traduire(page.applied, plan);
    expect(translated.plan.map((op) => op.op)).toEqual(['deplacer', 'tourner']);
    const after = appliquerOperations(plan, translated.plan, ctx);
    const made = await fabriquer(after, ctx);
    const room = JSON.parse(made.fichiers.get(`interieurs/${ROOM}.json`) ?? '{}') as {
      objects: { id: string; x: number; y: number; rotation: number }[];
    };
    const inMemory = (page.files[FILE] as typeof room).objects;
    for (const id of ['cafe-table-1', ...carried.map((m) => m.id)]) {
      const fromPlan = room.objects.find((o) => o.id === id);
      const fromPage = inMemory.find((o) => o.id === id);
      expect(fromPlan, id).toMatchObject({
        x: fromPage?.x,
        y: fromPage?.y,
        rotation: fromPage?.rotation,
      });
    }
  });

  it('une pose s’insère après les meubles du même type, jamais en fin de liste', () => {
    const op: SourceOperation = {
      op: 'poser',
      fichier: FILE,
      liste: 'objects',
      objet: { id: 'essai', type: 'chaise', x: 3.5, y: 0.5, rotation: 0, pourquoi: 'essai' },
    };
    const translated = traduire([op], plan);
    const chairs = plan.interieurs[ROOM]?.meubles.filter((m) => m.type === 'chaise') ?? [];
    expect(translated.plan[0]).toMatchObject({ op: 'poser', dans: ROOM, apres: chairs.at(-1)?.id });
    expect(translated.interieurs).toEqual([ROOM]);
  });

  it('refuse en clair: pourquoi manquant, objet hors du plan, deux lieux', () => {
    const posed: SourceOperation = {
      op: 'poser',
      fichier: FILE,
      liste: 'objects',
      objet: { id: 'essai', type: 'chaise', x: 3.5, y: 0.5, rotation: 0 },
    };
    expect(() => traduire([posed], plan)).toThrow(/pourquoi/);
    expect(() =>
      traduire(
        [
          {
            op: 'retirer',
            fichier: 'lieux/aubrune/carte.json',
            liste: 'objects',
            id: 'un-arbre',
            index: 0,
          },
        ],
        plan,
      ),
    ).toThrow(/pas un meuble du plan du dehors/);
  });

  it('un meuble de départ d’un logement s’écrit dans son fichier, pas dans le plan', () => {
    const housing = Object.values(content.places.aubrune?.housings ?? {}).find(
      (h) => (h.furnished ?? []).length > 0,
    );
    expect(housing).toBeDefined();
    if (housing === undefined) return;
    const first = housing.furnished?.[0];
    const op: SourceOperation = {
      op: 'deplacer',
      fichier: `lieux/aubrune/logements/${housing.id}.json`,
      liste: 'furnished',
      id: 'pose-0',
      index: 0,
      x: (first?.x ?? 0) + 1,
      y: first?.y ?? 0,
      rotation: 0,
    };
    const translated = traduire([op], plan);
    expect(translated.plan).toEqual([]);
    const doc = translated.logements.get(`donnees/lieux/aubrune/logements/${housing.id}.json`) as {
      furnished: { x: number }[];
    };
    expect(doc.furnished[0]?.x).toBe((first?.x ?? 0) + 1);
  });
});

describe('atelier: --quand, la condition nommée d’un meuble du dehors', () => {
  const plan = lirePlan(dossierPlan('aubrune'));
  const ctx = chargerContexte('aubrune');
  const MAP = 'lieux/aubrune/carte.json';
  // Les meubles du dehors posés à la main avec les seuls champs que l'outil écrit (dont les décors
  // d'histoire du bourg qui change): l'outil les réécrit à l'identique, ordre des champs compris.
  const FIELDS = ['id', 'type', 'x', 'y', 'rotation', 'pourquoi', 'acte', 'quand'];
  const story = plan.mobilier.meubles.filter(
    (m) => m.quand !== undefined && Object.keys(m).every((k) => FIELDS.includes(k)),
  );

  it('l’outil réécrit chaque ligne posée à la main à l’identique', () => {
    expect(story.length).toBeGreaterThanOrEqual(20);
    for (const m of story) {
      if (m.type === null || m.quand === undefined) continue;
      const without = structuredClone(plan);
      without.mobilier.meubles = without.mobilier.meubles.filter((o) => o.id !== m.id);
      const op: SourceOperation = {
        op: 'poser',
        fichier: MAP,
        liste: 'objects',
        objet: {
          id: m.id,
          type: m.type,
          x: m.x,
          y: m.y,
          rotation: m.rotation,
          pourquoi: m.pourquoi,
          quand: m.quand,
        },
      };
      const [written] = traduire([op], without).plan;
      expect(written?.op === 'poser' ? JSON.stringify(written.meuble) : null, m.id).toBe(
        JSON.stringify(m),
      );
    }
  });

  it('la page garde l’objet montré en mémoire, sans le champ du plan', () => {
    const space = resolveSpace(content, 'aubrune');
    const page = applyOperations(base, base, content, space, [
      {
        op: 'poser',
        id: 'essai-quand',
        type: 'chaise',
        x: 254.5,
        y: 108.5,
        pourquoi: 'essai',
        quand: 'cafe-ouvert',
      },
    ]);
    expect(page.applied[0]).toMatchObject({ op: 'poser', objet: { quand: 'cafe-ouvert' } });
    const objects = (page.files[MAP] as { objects: Record<string, unknown>[] }).objects;
    const posed = objects.find((o) => o.id === 'essai-quand');
    expect(posed).toBeDefined();
    expect(posed && 'quand' in posed).toBe(false);
  });

  it('déplacer avec --quand écrit la condition; une condition inconnue ou un intérieur sont refusés', () => {
    const m = story[0];
    if (m === undefined) throw new Error('aucun décor d’histoire');
    const moved = traduire(
      [
        {
          op: 'deplacer',
          fichier: MAP,
          liste: 'objects',
          id: m.id,
          index: 0,
          x: m.x,
          y: m.y,
          rotation: m.rotation,
          quand: 'cafe-ferme',
        },
      ],
      plan,
    );
    const after = appliquerOperations(plan, moved.plan, ctx);
    expect(after.mobilier.meubles.find((o) => o.id === m.id)?.quand).toBe('cafe-ferme');
    const unknown = traduire(
      [
        {
          op: 'deplacer',
          fichier: MAP,
          liste: 'objects',
          id: m.id,
          index: 0,
          x: m.x,
          y: m.y,
          rotation: m.rotation,
          quand: 'cafe-repeint',
        },
      ],
      plan,
    );
    expect(() => appliquerOperations(plan, unknown.plan, ctx)).toThrow(
      /condition « cafe-repeint » absente/,
    );
    expect(() =>
      traduire(
        [
          {
            op: 'poser',
            fichier: FILE,
            liste: 'objects',
            objet: {
              id: 'essai',
              type: 'chaise',
              x: 3.5,
              y: 0.5,
              rotation: 0,
              pourquoi: 'essai',
              quand: 'cafe-ouvert',
            },
          },
        ],
        plan,
      ),
    ).toThrow(/seulement pour un meuble du dehors/);
  });
});

describe('atelier: le contrôle de cohérence, branché par un point d’appel', () => {
  const op: SourceOperation = {
    op: 'poser',
    fichier: FILE,
    liste: 'objects',
    objet: { id: 'essai', type: 'chaise', x: 3.5, y: 0.5, rotation: 0, pourquoi: 'essai' },
  };
  const strict: ControleCoherence = (cible) =>
    cible.genre === 'interieur' && cible.interieur.meubles.some((m) => m.id === 'essai')
      ? [{ niveau: 'erreur', message: 'chaise devant le poste de Colette', meuble: 'essai' }]
      : [];

  it('une erreur bloque, sauf « malgré »; rien n’est écrit en essai', async () => {
    const blocked = await enregistrerOperations([op], { controle: strict, ecrire: false });
    expect(blocked).toMatchObject({ enregistre: false, raison: 'controle' });
    expect(blocked.controle[0]).toMatchObject({ niveau: 'erreur', meuble: 'essai' });
    const forced = await enregistrerOperations([op], {
      controle: strict,
      ecrire: false,
      malgre: 'essai du point d’appel',
    });
    expect(forced).toMatchObject({ enregistre: false, raison: 'essai' });
  });

  it('un contrôle qui rend n’importe quoi est une panne, pas un feu vert', () => {
    const broken = (() => [{ niveau: 'peut-etre' }]) as unknown as ControleCoherence;
    expect(() =>
      lancerControle(broken, [{ genre: 'dehors', meubles: [], touches: [] }], new Map(), {
        paquet: '.',
        lieu: 'aubrune',
        plan: lirePlan(dossierPlan('aubrune')),
        logements: new Map(),
      }),
    ).toThrow(/illisible/);
  });

  it('le vrai contrôle bloque ce que l’on casse: une table sur le seuil du café', async () => {
    const move: SourceOperation = {
      op: 'deplacer',
      fichier: FILE,
      liste: 'objects',
      id: 'cafe-table-2',
      index: 0,
      x: 3.5,
      y: 4.5,
      rotation: 0,
    };
    const result = await enregistrerOperations([move], {
      controle: controleAtelier,
      ecrire: false,
    });
    expect(result).toMatchObject({ enregistre: false, raison: 'controle' });
    const fresh = result.enregistre ? [] : result.controle.filter((d) => d.ancien !== true);
    expect(fresh.some((d) => d.niveau === 'erreur' && d.message.includes('[portes]'))).toBe(true);
  });

  it('une erreur déjà là avant les opérations s’affiche mais ne bloque pas', async () => {
    // Factice: une erreur que la pièce a déjà, quoi que l'on y fasse.
    const old: ControleCoherence = () => [{ niveau: 'erreur', message: 'déjà là avant' }];
    const tidy: SourceOperation = {
      op: 'deplacer',
      fichier: FILE,
      liste: 'objects',
      id: 'cafe-balai',
      index: 0,
      x: 5.5,
      y: 0.5,
      rotation: 0,
    };
    const result = await enregistrerOperations([tidy], { controle: old, ecrire: false });
    expect(result).toMatchObject({ enregistre: false, raison: 'essai' });
    expect(result.enregistre ? [] : result.controle).toMatchObject([{ ancien: true }]);
  });
});

describe('atelier: où peut-on le mettre ?', () => {
  it('liste les places d’une armoire dans la salle du café, dos au mur d’abord', () => {
    const space = resolveSpace(content, ROOM);
    const look = (index: 0 | 1): ReturnType<typeof defaultPlayerLook> =>
      defaultPlayerLook(index, null, content.settings.start.shapes, '#d9654f', content.catalogue);
    const { world, state } = buildWorld(content, {
      place: 'aubrune',
      moment: DEFAULT_MOMENT,
      witnesses: [{ pose: 'range' }, { pose: 'range' }],
      looks: [look(0), look(1)],
      villagers: false,
    });
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('aubrune absent');
    const found = findPlaces({
      content,
      place,
      state,
      world,
      space,
      pieces: piecesOf(base, space),
      options: { type: 'armoire', piece: 'salle', rotation: 2 },
    });
    expect(found.report.possibles).toBeGreaterThan(0);
    const best = found.report.places[0];
    expect(best?.notes.join(' ')).toMatch(/dos au mur/);
    // Aucune place retenue ne chevauche un meuble de la pièce (même couche, au sol).
    const scn = relationScene(base, content, space);
    for (const c of found.onMap) {
      for (const o of scn.objects) {
        if (o.def === undefined || o.on !== undefined || o.def.deco?.layer !== 'floor') continue;
        const hw = (o.rotation % 2 === 0 ? o.def.size.w : o.def.size.h) / 2;
        const hh = (o.rotation % 2 === 0 ? o.def.size.h : o.def.size.w) / 2;
        const overlap =
          Math.abs(c.x - o.x) < 0.5 + hw - 1e-6 && Math.abs(c.y - o.y) < 0.5 + hh - 1e-6;
        expect(overlap, `${String(c.x)},${String(c.y)} sur ${o.id}`).toBe(false);
      }
    }
  });
});
