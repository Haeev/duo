// Reprise des sauvegardes de la version publiée 0.22.0 (11 novembre) par le jeu actuel. Les fichiers
// de `tests/donnees/sauvegardes-0.22.0/` ont été fabriqués avec le code de la 0.22.0 (voir le README
// du dossier). `DATA_SCHEMA` et `STAGE_FLOOR` n'ont pas bougé: ce test regarde donc ce que ce
// numéro ne dit pas (lieu remanié, pièce ajoutée, meubles déplacés, objets nouveaux).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createMemoryStore, startLocalDuo } from '@duo/sdk-dev';
import { describe, expect, it } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import type { Content } from '../src/donnees/charger';
import type { HousingState } from '../src/etat/logement';
import type { WorldState } from '../src/etat/monde';
import { restoreWorld, snapshotOf, summaryOf, labelOf } from '../src/sauvegarde/sauvegarde';
import { createSession } from '../src/session';
import { fieldView } from '../src/simulation/cultures/potager';
import { placementRefusal } from '../src/simulation/logement/pose';
import { isStuck } from '../src/simulation/noyau/deblocage';
import { idleInput } from '../src/simulation/noyau/entrees';
import { bodyCollides } from '../src/simulation/noyau/grille';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { addItem } from '../src/simulation/sac/inventaire';
import { gameContent, MEMBERS } from './aides';
import { act, contextOf, wait } from './aides-l3';
import { visitObject } from './aides-visite';

const content: Content = gameContent();
const HOUSE = 'maison-du-garde';
const ROOM = 'salle-d-eau';

/** Les sauvegardes rangées: du premier pas dans le train à la fin du chapitre. */
const SAVES = [
  'debut',
  'milieu',
  'maison-complete',
  'acte1-fini',
  'acte2-milieu',
  'acte3-fini',
] as const;
type SaveName = (typeof SAVES)[number];

function readRaw(name: SaveName): unknown {
  const path = fileURLToPath(new URL(`./donnees/sauvegardes-0.22.0/${name}.json`, import.meta.url));
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

/** Le chemin de chargement de Duo (`restoreWorld`, puis `createSim`), sans autre aide. */
function load(name: SaveName): Sim {
  const restored = restoreWorld(content, { dataSchema: 2, data: readRaw(name) }, MEMBERS);
  if (!restored.ok) throw new Error(`${name}: ${restored.reason}`);
  expect(restored.notice, name).toBeNull();
  return createSim(content, restored.world);
}

function housingOf(sim: Sim): HousingState {
  const state = sim.world.places.aubrune?.housing?.[HOUSE];
  if (state === undefined) throw new Error('maison absente');
  return state;
}

/** Les objets du jeu que la carte du lieu courant nomme et que la sauvegarde ne connaît pas. */
function unknownToSave(sim: Sim, saved: WorldState): string[] {
  const place = content.places[sim.world.common.place];
  const known = saved.places[sim.world.common.place]?.objects ?? {};
  return (place?.map.objects ?? []).filter((o) => !(o.id in known)).map((o) => o.id);
}

describe('sauvegardes 0.22.0 dans le jeu actuel', () => {
  it('chaque sauvegarde est reprise sans refus ni remarque, et son résumé du salon se lit', () => {
    for (const name of SAVES) {
      const result = restoreWorld(content, { dataSchema: 2, data: readRaw(name) }, MEMBERS);
      expect(result.ok, name).toBe(true);
      if (!result.ok) continue;
      expect(result.notice, name).toBeNull();
      const label = labelOf(summaryOf(result.world, content));
      expect(label.length, label).toBeLessThanOrEqual(40);
      expect(label, name).toMatch(/jour \d+/);
    }
  });

  it('par le chemin de Duo (stockage du faux hôte): l’hôte et l’invité retrouvent la partie du milieu', async () => {
    const raw = JSON.stringify(readRaw('milieu'))
      .replaceAll('membre-a', 'membre-hote')
      .replaceAll('membre-b', 'membre-invite');
    const store = createMemoryStore();
    await store.write(manifest.id, {
      slot: 1,
      label: 'Aubrune, jour 6, 10 h 00',
      dataSchema: 2,
      gameVersion: '0.22.0',
      moment: 'auto',
      savedAt: '2026-11-11T20:00:00.000Z',
      data: raw,
    });
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 99, store });
    try {
      await duo.start();
      const host = createSession({ duo: duo.hostGame, content });
      const guest = createSession({ duo: duo.guestGame, content });
      expect(host.notice).toBeNull();
      const sim = host.hostSim();
      if (sim === null) throw new Error('hôte sans simulation: la sauvegarde a été refusée');
      expect(sim.world.common).toMatchObject({ place: 'aubrune', day: 6, chest: 3800 });
      expect(sim.world.players[0].money).toBe(5200);
      for (let i = 1; i <= 60; i++) {
        host.step(idleInput(i));
        guest.step(idleInput(i));
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
      expect(guest.view.world()?.players[0].money).toBe(5200);
      expect(guest.view.world()?.common.day).toBe(6);
      host.dispose();
      guest.dispose();
    } finally {
      duo.dispose();
    }
  });

  it('garde argent, sac, jour, pièces achetées, meubles posés et culture en terre (partie du milieu)', () => {
    const sim = load('milieu');
    wait(sim, 3);
    const { players, common } = sim.world;
    expect([players[0].money, players[1].money, common.chest, common.day]).toEqual([
      5200, 1300, 3800, 6,
    ]);
    expect(players[0].toolbar[1]).toEqual({ item: 'buche', count: 5 });
    expect(players[0].toolbar[2]).toEqual({ item: 'graines-radis', count: 4 });
    expect(players[1].toolbar[1]).toEqual({ item: 'pierre', count: 3 });
    const rooms = housingOf(sim).rooms;
    expect(['salle', 'cuisine', 'chambre'].map((id) => rooms[id]?.state)).toEqual([
      'restored',
      'restored',
      'restored',
    ]);
    expect(sim.world.places.aubrune?.placed.map((p) => p.type).sort()).toEqual([
      'lit-simple',
      'tabouret-miel',
    ]);
    // Le radis semé reste en terre, assoiffé: la culture reprend où elle en était.
    expect(fieldView(sim, 'potager')?.[0]).toMatchObject({
      state: 'growing',
      crop: 'radis',
      stage: 0,
      thirsty: true,
    });
  });

  it('garde la mémoire, les amitiés et l’avancement des quêtes des parties avancées', () => {
    for (const name of ['acte1-fini', 'acte2-milieu', 'acte3-fini'] as const) {
      const before = (readRaw(name) as WorldState).progress;
      const sim = load(name);
      wait(sim, 5);
      const after = sim.world.progress;
      for (const key of Object.keys(before.memory)) expect(after.memory[key], key).toBeDefined();
      expect(after.bonds, name).toEqual(before.bonds);
      expect(after.opened, name).toEqual(before.opened);
      for (const [id, quest] of Object.entries(before.quests)) {
        // Une quête finie le reste; une quête en cours reste à son étape (le jeu peut la faire avancer).
        if (quest.done) expect(after.quests[id]?.done, `${name}/${id}`).toBe(true);
        else expect(after.quests[id]?.chapter, `${name}/${id}`).toBe(quest.chapter);
      }
    }
  });

  it('tous les identifiants relus existent encore: objets, meubles, quêtes, étapes, pièces, tenues, lieux', () => {
    const itemIds = (sim: Sim): string[] =>
      sim.world.players.flatMap((p) =>
        [...p.toolbar, ...(p.bag?.slots ?? [])].flatMap((s) => (s === null ? [] : [s.item])),
      );
    for (const name of SAVES) {
      const sim = load(name);
      const { world } = sim;
      for (const id of itemIds(sim))
        expect(content.items[id], `${name}: objet ${id}`).toBeDefined();
      for (const [placeId, state] of Object.entries(world.places)) {
        const place = content.places[placeId];
        expect(place, `${name}: lieu ${placeId}`).toBeDefined();
        for (const piece of state.placed)
          expect(content.props[piece.type], `${name}: meuble ${piece.type}`).toBeDefined();
        for (const ground of state.ground)
          expect(content.items[ground.stack.item], `${name}: objet au sol`).toBeDefined();
        for (const [housingId, housing] of Object.entries(state.housing ?? {})) {
          const def = place?.housings[housingId];
          expect(def, `${name}: logement ${housingId}`).toBeDefined();
          for (const room of Object.keys(housing.rooms))
            expect(
              def?.rooms.some((r) => r.id === room),
              `${name}: pièce ${room}`,
            ).toBe(true);
          for (const type of Object.keys(housing.stock))
            expect(content.props[type], `${name}: meuble rangé ${type}`).toBeDefined();
        }
      }
      const lines = new Map(Object.values(content.places).flatMap((p) => Object.entries(p.quests)));
      for (const [id, quest] of Object.entries(world.progress.quests)) {
        const steps = lines.get(id)?.chapters.flatMap((c) => c.steps.map((s) => s.id));
        expect(steps, `${name}: quête ${id}`).toBeDefined();
        for (const step of [quest.step, ...(quest.passed ?? [])])
          expect(steps, `${name}: étape ${id}/${step}`).toContain(step);
      }
      for (const id of world.common.story?.tracked ?? [])
        expect(id === null || lines.has(id), `${name}: quête suivie ${String(id)}`).toBe(true);
      for (const player of world.players)
        for (const piece of player.look?.pieces ?? [])
          expect(
            content.catalogue.pieces.some((p) => p.id === piece.id),
            `${name}: tenue ${piece.id}`,
          ).toBe(true);
    }
  });

  it('cinq secondes de simulation: monde valide, personne dans un mur ni coupé du quai', () => {
    for (const name of SAVES) {
      const sim = load(name);
      wait(sim, 5);
      const place = content.places[sim.world.common.place];
      const arrival = place?.map.points[place.def.station.arrival];
      const blockers = currentBlockers(content, sim.world);
      if (place === undefined || arrival === undefined || blockers === null)
        throw new Error(`${name}: lieu sans arrivée`);
      for (const player of sim.world.players) {
        const { x, y } = player.body;
        const radius = content.settings.movement.radius;
        expect(bodyCollides(blockers, x, y, radius), `${name}: ${player.name} dans un mur`).toBe(
          false,
        );
        expect(
          isStuck(blockers, x, y, radius, arrival.x, arrival.y, place.map.doors),
          `${name}: ${player.name} coupé du quai`,
        ).toBe(false);
      }
      // Ce qui est relu puis réécrit se relit: l'aller-retour ne perd rien.
      const again = snapshotOf(sim.world, content);
      expect(
        restoreWorld(
          content,
          { dataSchema: again.dataSchema, data: structuredClone(again.data) },
          MEMBERS,
        ).ok,
        name,
      ).toBe(true);
    }
  });

  it('un joueur qui se tenait là où le lieu a maintenant un meuble ou un mur est dégagé tout près', () => {
    // Cases libres en 0.22.0 et pleines aujourd'hui (haies, murets, bancs déplacés), une par amas.
    const cells = [
      [252, 118],
      [267, 118],
      [253, 113],
      [263, 115],
      [137, 212],
      [268, 103],
      [263, 121],
      [60, 214],
    ] as const;
    const restored = restoreWorld(content, { dataSchema: 2, data: readRaw('milieu') }, MEMBERS);
    if (!restored.ok) throw new Error(restored.reason);
    for (const [cx, cy] of cells) {
      const world = structuredClone(restored.world);
      world.players[0].body = { x: cx + 0.5, y: cy + 0.5, facing: 0, speed: 0 };
      const sim = createSim(content, world);
      const place = content.places.aubrune;
      const arrival = place?.map.points[place.def.station.arrival];
      const blockers = currentBlockers(content, sim.world);
      if (place === undefined || arrival === undefined || blockers === null)
        throw new Error('lieu');
      const body = sim.world.players[0].body;
      const radius = content.settings.movement.radius;
      const label = `case ${String(cx)},${String(cy)}`;
      expect(
        isStuck(blockers, body.x, body.y, radius, arrival.x, arrival.y, place.map.doors),
        label,
      ).toBe(false);
      expect(Math.hypot(body.x - cx - 0.5, body.y - cy - 0.5), label).toBeLessThan(6);
    }
  });

  it('la salle d’eau est ajoutée à la maison, le baquet de départ remis une fois, le chantier se joue', () => {
    const sim = load('maison-complete');
    wait(sim, 1);
    const house = housingOf(sim);
    expect(house.rooms[ROOM]?.state).toBe('absent');
    expect(house.stock.baquet).toBe(1);
    // Réécrite puis relue, la partie ne reçoit pas un second baquet.
    const snapshot = snapshotOf(sim.world, content);
    const again = restoreWorld(
      content,
      { dataSchema: snapshot.dataSchema, data: structuredClone(snapshot.data) },
      MEMBERS,
    );
    if (!again.ok) throw new Error(again.reason);
    const second = createSim(content, again.world);
    wait(second, 1);
    expect(housingOf(second).stock.baquet).toBe(1);

    // Le tabouret posé dans l'ancienne troisième pièce est resté, dans la future salle d'eau.
    const place = content.places.aubrune;
    const housing = place?.housings[HOUSE];
    const state = sim.world.places.aubrune;
    const stool = state?.placed.find((p) => p.x === 17.5 && p.y === 215.5);
    if (place === undefined || housing === undefined || state === undefined || stool === undefined)
      throw new Error('tabouret de la salle d’eau absent de la sauvegarde');
    const verdict = (): string | null =>
      placementRefusal({
        content,
        place,
        state,
        world: sim.world,
        housing,
        candidate: stool,
        exclude: new Set([stool.id]),
      });
    expect(verdict()).toBe('outside');

    // Le chantier se paie, se travaille, et la pièce neuve accepte alors le tabouret.
    remember(contextOf(sim), 'aubrune.maison.salle-d-eau', true, 'duo');
    sim.world.players[0].money = 12_000;
    addItem(sim.content, sim.world.players[0], 'planche', 2);
    addItem(sim.content, sim.world.players[0], 'pierre', 6);
    visitObject(sim, 0, 'maison-chantier-salle-d-eau');
    act(sim, 0, { type: 'housing_supply', housing: HOUSE, room: ROOM });
    act(sim, 0, { type: 'housing_pay', housing: HOUSE, room: ROOM });
    act(sim, 0, { type: 'housing_work', housing: HOUSE, room: ROOM, on: true });
    wait(sim, 26);
    expect(housingOf(sim).rooms[ROOM]?.state).toBe('restored');
    expect(verdict()).toBeNull();
  });

  // ÉCHEC ATTENDU (bug à corriger par le manager, voir le rapport de recette): la carte actuelle a des
  // meubles que la 0.22.0 n'avait pas (25 sièges, 2 lits). Une sauvegarde de la 0.22.0 n'a pas leur
  // état de briques, et la reprise ne les crée pas: `freeSeat(undefined)` vaut -1, donc « Place
  // prise » et « Lit déjà pris » pour toujours (banc du tilleul, chaises de l'église, de
  // l'épicerie, lit de Basile). Une partie neuve n'a pas ce défaut.
  it.fails(
    'les sièges et lits que la 0.22.0 ne connaissait pas ont leur état et se laissent utiliser',
    () => {
      const saved = readRaw('milieu') as WorldState;
      const sim = load('milieu');
      wait(sim, 3);
      const place = content.places.aubrune;
      const without: string[] = [];
      for (const id of unknownToSave(sim, saved)) {
        const object = place?.map.objects.find((o) => o.id === id);
        const bricks = content.props[object?.type ?? '']?.bricks.map((b) => b.brick) ?? [];
        const states = sim.world.places.aubrune?.objects[id];
        if (bricks.includes('sit') && states?.sit === undefined) without.push(id);
        if (bricks.includes('sleep') && states?.sleep === undefined) without.push(id);
      }
      expect(without).toEqual([]);
    },
  );

  it.fails(
    'on s’assoit sur le banc du tilleul d’une partie 0.22.0 (le banc est neuf pour elle)',
    () => {
      const sim = load('milieu');
      visitObject(sim, 0, 'banc-tilleul');
      const events = act(sim, 0, { type: 'act' });
      expect(events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []))).toEqual([]);
      expect(events).toContainEqual(
        expect.objectContaining({ type: 'brick_used', target: 'banc-tilleul' }),
      );
    },
  );
});
