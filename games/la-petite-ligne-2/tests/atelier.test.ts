// L'Atelier (outil A1): ses parties pures. Les opérations en mémoire et leur forme « source », le
// monde fabriqué à un moment choisi, les caméras et la projection des calques. La page et le
// pilote se vérifient par `pnpm atelier:essai` (Chromium), hors de la suite rapide.
import { describe, expect, it } from 'vitest';
import {
  applyOperations,
  AtelierError,
  type Files,
  objectSources,
  resolveOperation,
  replayOperations,
  writeOperation,
  resolveSpace,
} from '../src/atelier/donnees';
import { startRank } from '../src/atelier/fusion';
import type { SourceOperation } from '../src/atelier/types';
import { buildWorld, DEFAULT_MOMENT, mergeMoment, type Witness } from '../src/atelier/monde';
import { projection, viewPose } from '../src/atelier/vue';
import { loadContent } from '../src/donnees/charger';
import { defaultPlayerLook } from '../src/rendu/personnages/apparence';
import { gameCameraSettings } from '../src/rendu/moteur';
import { isLockOpen } from '../src/simulation/lieux/verrous';
import { gameDataFiles } from './aides';

const base: Files = gameDataFiles();
const content = loadContent(base);
const RANGED: Witness = { pose: 'range' };

/** Un intérieur du jeu qui a un siège, trouvé dans les données (aucun identifiant en dur). */
function roomWithSeat(): { place: string; room: string; seat: string } {
  for (const place of Object.values(content.places))
    for (const room of place.interiors) {
      const file = base[`lieux/${place.def.id}/interieurs/${room.id}.json`] as {
        objects?: { id: string; type: string }[];
      };
      const seat = file.objects?.find((o) =>
        content.props[o.type]?.bricks.some((b) => b.brick === 'sit'),
      );
      if (seat !== undefined) return { place: place.def.id, room: room.id, seat: seat.id };
    }
  throw new Error('aucun intérieur avec un siège dans les données');
}

function looks(): [ReturnType<typeof defaultPlayerLook>, ReturnType<typeof defaultPlayerLook>] {
  const look = (index: 0 | 1): ReturnType<typeof defaultPlayerLook> =>
    defaultPlayerLook(index, null, content.settings.start.shapes, '#d9654f', content.catalogue);
  return [look(0), look(1)];
}

describe('atelier: espaces et opérations en mémoire', () => {
  const found = roomWithSeat();
  const space = resolveSpace(content, found.room);
  const file = `lieux/${found.place}/interieurs/${found.room}.json`;

  it('ouvre un intérieur par son identifiant, dans son propre repère', () => {
    expect(space.place).toBe(found.place);
    expect(space.interior).toBe(found.room);
    expect(resolveSpace(content, `${found.place}/${found.room}`).origin).toEqual(space.origin);
    expect(resolveSpace(content, found.place).interior).toBeNull();
    expect(() => resolveSpace(content, 'nulle-part')).toThrow(AtelierError);
  });

  it('FB01: chaque opération dit ce que la page montrait avant elle', () => {
    const before = content.places[found.place]?.map.objects.find((o) => o.id === found.seat);
    if (before === undefined) throw new Error('siège absent');
    const seen = {
      x: before.x - space.origin.x,
      y: before.y - space.origin.y,
      rotation: before.rotation,
    };
    const { applied } = applyOperations(base, base, content, space, [
      { op: 'deplacer', id: found.seat, dx: -0.5 },
      { op: 'tourner', id: found.seat, quarts: 1 },
    ]);
    expect(applied[0]).toMatchObject({ avant: seen });
    expect(applied[1], 'après la première').toMatchObject({ avant: { ...seen, x: seen.x - 0.5 } });
  });

  it('déplace un meuble: la source reçoit les coordonnées de son fichier, le dépôt reste intact', () => {
    const before = content.places[found.place]?.map.objects.find((o) => o.id === found.seat);
    expect(before).toBeDefined();
    if (before === undefined) return;
    const local = { x: before.x - space.origin.x, y: before.y - space.origin.y };
    const result = applyOperations(base, base, content, space, [
      { op: 'deplacer', id: found.seat, dx: -0.5 },
      { op: 'tourner', id: found.seat, quarts: 1 },
    ]);
    expect(result.applied).toHaveLength(2);
    expect(result.applied[0]).toMatchObject({
      op: 'deplacer',
      fichier: file,
      liste: 'objects',
      id: found.seat,
      x: local.x - 0.5,
      y: local.y,
    });
    const after = result.content.places[found.place]?.map.objects.find((o) => o.id === found.seat);
    expect(after?.x).toBeCloseTo(before.x - 0.5);
    expect(after?.rotation).toBe((before.rotation + 1) % 4);
    // Le fichier du dépôt n'a pas bougé: seule la copie est écrite.
    expect(base[file]).not.toBe(result.files[file]);
    expect(
      loadContent(base).places[found.place]?.map.objects.find((o) => o.id === found.seat)?.x,
    ).toBe(before.x);
    // Les opérations résolues se rejouent telles quelles (rechargement de la page, outil A3).
    const replayed = replayOperations(
      base,
      JSON.parse(JSON.stringify(result.applied)) as SourceOperation[],
    );
    expect(
      replayed.content.places[found.place]?.map.objects.find((o) => o.id === found.seat),
    ).toEqual(after);
  });

  it('FE: rejouée sur des données plus récentes, une opération montre ce qui sera enregistré', () => {
    const { applied } = applyOperations(base, base, content, space, [
      { op: 'tourner', id: found.seat, quarts: 1 },
    ]);
    const { applied: bouge } = applyOperations(base, base, content, space, [
      { op: 'deplacer', id: found.seat, dx: -0.5 },
    ]);
    // Quelqu'un d'autre a avancé et retourné le siège entre-temps.
    const plusTard = structuredClone<Files>(base);
    const siege = (files: Readonly<Files>): { x: number; y: number; rotation: number } => {
      const { objects } = files[file] as {
        objects: { id: string; x: number; y: number; rotation: number }[];
      };
      const seat = objects.find((o) => o.id === found.seat);
      if (seat === undefined) throw new Error('siège absent');
      return seat;
    };
    const vu = { ...siege(base) };
    const la = siege(plusTard);
    Object.assign(la, { x: vu.x - 1, rotation: (vu.rotation + 2) % 4 });
    const tourne = siege(replayOperations(plusTard, applied).files);
    expect(tourne, 'tourné, là où il est maintenant').toMatchObject({
      ...{ x: vu.x - 1, y: vu.y, rotation: (vu.rotation + 1) % 4 },
    });
    const deplace = siege(replayOperations(plusTard, bouge).files);
    expect(deplace, 'à la place choisie, dans son sens d’aujourd’hui').toMatchObject({
      ...{ x: vu.x - 0.5, y: vu.y, rotation: (vu.rotation + 2) % 4 },
    });
  });

  it('FE: une opération qui ne tient plus se nomme, les autres restent', () => {
    const { applied } = applyOperations(base, base, content, space, [
      { op: 'tourner', id: found.seat, quarts: 1 },
    ]);
    const perdue: SourceOperation = {
      ...{ op: 'retirer', fichier: file, liste: 'objects', id: 'parti-depuis', index: 0 },
    };
    const fausse: SourceOperation = {
      ...{ op: 'poser', fichier: file, liste: 'objects' },
      objet: { id: 'essai-faux', type: 'type-inconnu', x: 1, y: 1, rotation: 0 },
    };
    const double: SourceOperation = {
      ...{ op: 'poser', fichier: file, liste: 'objects' },
      objet: { id: found.seat, type: 'chaise', x: 1.5, y: 1.5, rotation: 0 },
    };
    const suite = replayOperations(base, [perdue, ...applied, fausse, double]);
    expect(suite.kept).toEqual(applied);
    expect(suite.dropped.map((d) => d.op)).toEqual([perdue, fausse, double]);
    expect(suite.dropped[0]?.why).toMatch(/introuvable/);
    expect(suite.dropped[1]?.why).toMatch(/type-inconnu/);
    expect(suite.dropped[2]?.why).toMatch(/déjà/);
  });

  it('FH01: une pose qui tombe emporte la suite sur le même nom: le meuble d’un autre n’est pas touché', () => {
    const autre = { type: 'chaise', x: 1.5, y: 1.5, rotation: 0 } as const;
    const pose = (id: string, extra: object = {}): SourceOperation => ({
      ...{ op: 'poser', fichier: file, liste: 'objects' },
      objet: { id, ...autre, ...extra },
    });
    const suite: SourceOperation[] = [
      { op: 'retirer', fichier: file, liste: 'objects', id: found.seat, index: 0 },
    ];
    const { kept, dropped, files } = replayOperations(base, [pose(found.seat), ...suite]);
    expect(kept).toEqual([]);
    expect(dropped.map((d) => d.why)).toEqual([
      expect.stringMatching(/déjà pris/),
      expect.stringMatching(/pose.*tombée/),
    ]);
    expect(files[file], 'rien n’a bougé').toEqual(base[file]);
    // Posé dessus: il tombe aussi, et ce qui le suit.
    const dessus = replayOperations(base, [
      pose(found.seat),
      pose('essai-dessus', { on: found.seat }),
      { ...suite[0], id: 'essai-dessus' } as SourceOperation,
    ]);
    expect(dessus.dropped).toHaveLength(3);
  });

  it('FE03: une erreur d’un autre type ne fait tomber que son opération', () => {
    const { applied } = applyOperations(base, base, content, space, [
      { op: 'tourner', id: found.seat, quarts: 1 },
    ]);
    // Écrite par une autre version de l'outil: sa lecture lève, sans être un refus prévu.
    const cassee = { ...applied[0], op: 'deplacer', x: 9.5, avant: null };
    const suite = replayOperations(base, [cassee as unknown as SourceOperation, ...applied]);
    expect(suite.kept).toEqual(applied);
    expect(suite.dropped).toHaveLength(1);
  });

  it('FE: un meuble de départ se reconnaît pareil à la page et à l’enregistrement, jumeaux compris', () => {
    const lit = { prop: 'lit', x: 1.5, y: 1.5, rotation: 0 };
    const op: SourceOperation = {
      ...{ op: 'deplacer', fichier: 'f', liste: 'furnished', id: 'pose-0', index: 0, prop: 'lit' },
      ...{ x: 2.5, y: 1.5, rotation: 0, avant: { x: 1.5, y: 1.5, rotation: 0 } },
    };
    const table = { prop: 'table', x: 5.5, y: 1.5, rotation: 0 };
    const joue = (...furnished: object[]): unknown => {
      const data = { f: { furnished } };
      const files: Files = { ...data };
      writeOperation(files, data, op);
      return (files.f as { furnished: unknown[] }).furnished;
    };
    expect(joue(table, lit), 'son rang a changé').toEqual([table, { ...lit, x: 2.5 }]);
    expect(startRank([lit, lit], op), 'jumeaux: celui du rang vu').toBe(0);
    expect(startRank([table, lit, lit], op), 'jumeaux décalés: on ne devine pas').toBe(-1);
    expect(() => joue(table, lit, lit)).toThrow(/pose-0.*n’est plus/);
  });

  it('FE06, FD06: la page dit le type, la place et les jumeaux d’un meuble de départ', () => {
    const lit = { prop: 'lit', x: 1.5, y: 1.5, rotation: 0 };
    const jumeau = { ...lit, x: 4.5 };
    const op: SourceOperation = {
      ...{ op: 'deplacer', fichier: 'f', liste: 'furnished', id: 'pose-0', index: 0, prop: 'lit' },
      ...{ x: 1.5, y: 1.5, rotation: 1, avant: { x: 1.5, y: 1.5, rotation: 0 } },
    };
    // Le premier retiré ailleurs, son jumeau est à son rang: ce n'est pas lui qu'on tourne.
    expect(startRank([jumeau], { ...op, jumeaux: true })).toBe(-1);
    expect(startRank([jumeau], op), 'seul de son type: il a été déplacé').toBe(0);
    expect(startRank([jumeau, { ...lit, y: 9.5 }], op), 'deux aujourd’hui: on ne devine pas').toBe(
      -1,
    );

    const depart = Object.values(content.places).flatMap((place) =>
      Object.values(place.housings).flatMap((h) =>
        (h.furnished ?? []).map((piece, index) => ({ place: place.def.id, piece, index })),
      ),
    )[0];
    if (depart === undefined) throw new Error('aucun meuble de départ');
    const { piece, place } = depart;
    const ici = resolveSpace(content, place);
    for (const geste of [
      { op: 'tourner', id: 'pose-0', quarts: 1 },
      { op: 'deplacer', id: 'pose-0', dx: 0.5 },
      { op: 'retirer', id: 'pose-0' },
    ] as const)
      expect(resolveOperation({ ...base }, content, ici, geste), geste.op).toMatchObject({
        ...{ liste: 'furnished', index: 0, prop: piece.prop },
        avant: { x: piece.x, y: piece.y, rotation: piece.rotation },
      });

    // Le drapeau vient de la page: posé dès qu'un autre meuble de départ a le même type, pas avant.
    const geste = { op: 'tourner', id: 'pose-0', quarts: 1 } as const;
    expect(resolveOperation({ ...base }, content, ici, geste)).not.toHaveProperty('jumeaux');
    const deux = structuredClone<Files>(base);
    const logement = Object.values(deux).find(
      (f): f is { furnished: object[] } =>
        Array.isArray((f as { furnished?: unknown }).furnished) &&
        JSON.stringify((f as { furnished: unknown[] }).furnished[0]) === JSON.stringify(piece),
    );
    if (logement === undefined) throw new Error('logement introuvable');
    logement.furnished.push({ ...piece, x: piece.x + 1 });
    expect(resolveOperation(deux, content, ici, geste)).toMatchObject({ jumeaux: true });
  });

  it('pose et retire, et refuse ce que les données ne tiennent pas', () => {
    const posed = applyOperations(base, base, content, space, [
      { op: 'poser', id: 'atelier-essai-chaise', type: 'chaise', x: 1.5, y: 1.5, rotation: 1 },
    ]);
    expect(
      objectSources(posed.files, posed.content, found.place).get('atelier-essai-chaise'),
    ).toMatchObject({ fichier: file, liste: 'objects' });
    const removed = applyOperations(posed.files, base, posed.content, space, [
      { op: 'retirer', id: 'atelier-essai-chaise' },
    ]);
    expect(
      removed.content.places[found.place]?.map.objects.some((o) => o.id === 'atelier-essai-chaise'),
    ).toBe(false);
    expect(() =>
      applyOperations(base, base, content, space, [
        { op: 'deplacer', id: found.seat, x: 500, y: 1 },
      ]),
    ).toThrow(/hors de la pièce/);
    expect(() =>
      applyOperations(base, base, content, space, [
        { op: 'poser', id: 'x', type: 'meuble-inconnu', x: 1, y: 1 },
      ]),
    ).toThrow(/type de meuble inconnu/);
    expect(() =>
      applyOperations(base, base, content, space, [{ op: 'retirer', id: 'objet-inconnu' }]),
    ).toThrow(/objet inconnu/);
  });
});

describe('atelier: le monde à un moment choisi', () => {
  const found = roomWithSeat();

  it('pose l’heure, le jour de la saison, les actes passés et les verrous', () => {
    const moment = mergeMoment(content, DEFAULT_MOMENT, {
      heure: '22:15',
      saison: 'hiver',
      jour: 3,
      meteo: 'neige',
      acte: 2,
      verrous: 'tous',
    });
    const { world, alerts } = buildWorld(content, {
      place: 'aubrune',
      moment,
      witnesses: [RANGED, RANGED],
      looks: looks(),
      villagers: true,
    });
    expect(alerts).toEqual([]);
    expect(world.minutes).toBe(22 * 60 + 15);
    expect(world.common.day).toBe(3 * content.settings.clock.seasonDays + 3);
    expect(world.common.weather).toBe('snow');
    const place = content.places.aubrune;
    const firstAct = Object.values(place?.quests ?? {}).find(
      (line) => line.kind === 'main' && line.saga?.act === 1,
    );
    expect(firstAct).toBeDefined();
    expect(world.progress.quests[firstAct?.id ?? '']?.done).toBe(true);
    for (const id of Object.keys(place?.map.locks ?? {}))
      expect(isLockOpen({ content, world }, id), id).toBe(true);
    expect(Object.keys(world.places.aubrune?.villagers ?? {}).length).toBeGreaterThan(0);
  });

  it('assoit un témoin par la vraie brique, et dit ce qu’il n’a pas pu faire', () => {
    const seated = buildWorld(content, {
      place: found.place,
      moment: DEFAULT_MOMENT,
      witnesses: [{ pose: 'assis', object: found.seat, seat: null }, RANGED],
      looks: looks(),
      villagers: false,
    });
    expect(seated.alerts).toEqual([]);
    expect(seated.state.objects[found.seat]?.sit).toContain(0);
    const prop = content.places[found.place]?.map.objects.find((o) => o.id === found.seat);
    expect(seated.world.players[0].body.x).toBeCloseTo(prop?.x ?? Number.NaN, 0);
    const lost = buildWorld(content, {
      place: found.place,
      moment: DEFAULT_MOMENT,
      witnesses: [{ pose: 'assis', object: 'objet-inconnu', seat: null }, RANGED],
      looks: looks(),
      villagers: false,
    });
    expect(lost.alerts[0]).toMatch(/objet inconnu/);
  });
});

describe('atelier: caméras et projection des calques', () => {
  const settings = gameCameraSettings('encre');
  const request = {
    target: { x: 20, y: 30 },
    yawDeg: null,
    pitchDeg: null,
    width: null,
    bounds: { x: 0, y: 0, width: 100, height: 100 },
    framing: null,
    closedExtent: null,
    closedShare: 0.8,
    aspect: 16 / 9,
    settings,
    hidePlayers: [true, true] as const,
  };

  it('la caméra du jeu a l’angle et le zoom du jeu', () => {
    const pose = viewPose({ ...request, kind: 'jeu' });
    expect(pose.width).toBe(settings.defaultWidth);
    expect(pose.yaw).toBeCloseTo((settings.defaultYawDeg * Math.PI) / 180);
    expect(pose.asInGame).toBe(true);
    expect(pose.x).toBeCloseTo(20);
  });

  it('le plan est à l’échelle, nord en haut, et la projection s’inverse', () => {
    const pose = viewPose({ ...request, kind: 'dessus', width: 48 });
    const proj = projection(pose, settings.focusHeight, 960, 540, () => 0);
    expect(proj.pxPerMetre).toBe(20);
    expect(proj.toScreen(20, 30)).toEqual({ x: 480, y: 270 });
    // Un mètre à l'est: 20 points à droite; un mètre au nord: 20 points plus haut.
    expect(proj.toScreen(21, 30).x).toBeCloseTo(500);
    expect(proj.toScreen(20, 29).y).toBeCloseTo(250);
    // À la verticale, la hauteur ne déplace rien.
    expect(proj.toScreen(20, 30, 3).y).toBeCloseTo(270);
    const back = proj.toGround(500, 250);
    expect(back?.x).toBeCloseTo(21);
    expect(back?.y).toBeCloseTo(29);
  });

  it('une vue libre cadre la pièce entière et retrouve le sol sous un point de l’image', () => {
    const framing = { box: { x0: 14, y0: 26, x1: 26, y1: 34 }, height: 2.6 };
    const pose = viewPose({ ...request, kind: 'libre', yawDeg: 135, framing });
    const proj = projection(pose, settings.focusHeight, 960, 540, () => 0);
    for (const [x, y] of [
      [14, 26],
      [26, 26],
      [26, 34],
      [14, 34],
    ] as const)
      for (const h of [0, 2.6]) {
        const p = proj.toScreen(x, y, h);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(960);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(540);
      }
    const p = proj.toScreen(17, 31);
    const ground = proj.toGround(p.x, p.y);
    expect(ground?.x).toBeCloseTo(17);
    expect(ground?.y).toBeCloseTo(31);
  });
});
