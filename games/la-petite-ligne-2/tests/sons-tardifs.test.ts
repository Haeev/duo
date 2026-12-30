// Les sons qui ne servent que loin d'Aubrune (FJ05): déclarés tardifs, chargés avec leur lieu,
// jamais muets là où on peut les entendre.
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { lateSystems, systemHere } from '../src/audio/arrivees';
import { createAudioEngine, type AudioEngineOptions } from '../src/audio/moteur';
import { LISTENING } from '../src/audio/musique/contexte';
import type { EventRule } from '../src/audio/schemas';
import { crossProblems, loadTables } from '../src/audio/table';
import type { Content } from '../src/donnees/charger';
import { placeSystem } from '../src/simulation/noyau/systeme-de-lieu';
import { PLACE_SYSTEMS, registerPlaceSystem } from '../src/simulation/noyau/systemes-de-lieu';
import { gameContent } from './aides';
import { openHautefonte } from './aides-hautefonte';
import { fakeAudio, fakeRandom } from './aides-regie';

const tables = loadTables();
const { sounds, events, tuning } = tables;
/** Ce que le jeu a au lancement: Aubrune, le train de nuit, les gares d'essai; pas Hautefonte. */
const content = gameContent();

/** Les règles qui ne peuvent jouer que si ce système est là. */
const OWN: Readonly<Record<string, (rule: EventRule) => boolean>> = {
  tramway: ({ on }) => on.startsWith('tram_') || on === 'rendezvous_met',
  service: ({ on, where }) =>
    on.startsWith('service_') ||
    (on === 'money_changed' && where.by === 'service') ||
    (on === 'gesture_started' && where.clip === 'laver-assiette'),
  rue: ({ on }) => ['browse_opened', 'listened', 'fed', 'wait_started'].includes(on),
};

/** Sons `rue-*` du lancement, et la brique posée à Aubrune qui les fait entendre. */
const AT_LAUNCH: Readonly<Record<string, string>> = { 'rue-lire': 'read' };

/** Usages d'un son hors des événements: pas, signaux de l'interface, visée, sons tenus. */
const otherUses = (id: string): readonly string[] => [
  ...Object.entries(events.cues).flatMap(([cue, sound]) => (sound === id ? [`cues.${cue}`] : [])),
  ...(events.aim === id ? ['aim'] : []),
  ...Object.entries(tuning.steps.surfaces).flatMap(([s, sound]) => (sound === id ? [s] : [])),
  ...tuning.held.flatMap(({ source, steps }) =>
    source !== 'tram.riding' && steps.some(({ sound }) => sound === id) ? [source] : [],
  ),
];
const rulesOf = (id: string): readonly EventRule[] => events.rules.filter((r) => r.sound === id);
const bricksOf = (place: string): ReadonlySet<string> =>
  new Set(
    (content.places[place]?.map.objects ?? []).flatMap(({ type }) =>
      (content.props[type]?.bricks ?? []).map(({ brick }) => brick),
    ),
  );

describe('déclaration des sons tardifs', () => {
  it('tout son que seul un système de lieu fait jouer, et tout `rue-*`, dit lequel', () => {
    for (const [id, { system }] of Object.entries(sounds)) {
      const rules = rulesOf(id);
      const alone = Object.entries(OWN).find(
        ([, owns]) => rules.length > 0 && rules.every(owns) && otherUses(id).length === 0,
      )?.[0];
      if (alone !== undefined) expect(system, id).toBe(alone);
      else if (id.startsWith('rue-') && !(id in AT_LAUNCH)) expect(system, id).toBeDefined();
      else if (id in AT_LAUNCH) expect(system, id).toBeUndefined();
    }
  });

  it('un son tardif ne sert à rien d’autre: il serait muet à Aubrune', () => {
    const late = Object.entries(sounds).filter(([, { system }]) => system !== undefined);
    expect(late.length).toBeGreaterThan(20);
    for (const [id, { system = '' }] of late) {
      const owns = OWN[system];
      expect(owns, id).toBeDefined();
      expect(otherUses(id), id).toEqual([]);
      for (const rule of rulesOf(id)) expect(owns?.(rule), `${id}: ${rule.on}`).toBe(true);
    }
  });

  it('au lancement, aucun lieu ne peut les faire entendre; `rue-lire`, si', () => {
    for (const place of Object.keys(content.places)) {
      for (const brick of ['browse', 'listen', 'feed', 'wait'])
        expect([...bricksOf(place)], place).not.toContain(brick);
      expect(Object.keys(content.places[place]?.services ?? {}), place).toEqual([]);
    }
    for (const brick of Object.values(AT_LAUNCH)) expect(bricksOf('aubrune')).toContain(brick);
    for (const id of ['service', 'rue']) expect(systemHere(id, content), id).toBe(false);
  });

  it('un système inconnu est une faute des tables, et son nom y est', () => {
    expect(crossProblems(tables)).toEqual([]);
    const copy = structuredClone(tables);
    Object.assign(copy.sounds['rue-attendre'] ?? {}, { system: 'servise' });
    expect(crossProblems(copy)).toEqual([
      'sons.json: rue-attendre.system: système inconnu « servise »',
    ]);
  });
});

describe('un système du son qui est aussi un système de lieu', () => {
  it('« service » donné d’avance: c’est encore le lieu qui dit s’il sert', async () => {
    // Les essais donnent les moteurs d'office; en jeu, celui du service peut rester là après la ville.
    const undo = PLACE_SYSTEMS.has('service')
      ? (): void => undefined
      : registerPlaceSystem({
          ...placeSystem('service', () => Promise.reject(new Error('jamais lu'))),
          now: () => ({ system: undefined }),
        });
    try {
      expect(PLACE_SYSTEMS.get('service')?.now()).not.toBeNull();
      expect(systemHere('service', content)).toBe(false);
      expect(systemHere('service', await openHautefonte())).toBe(true);
      expect(lateSystems().filter((id) => id === 'service')).toHaveLength(1);
    } finally {
      undo();
    }
  }, 60_000);
});

describe('chargement', () => {
  /** Le moteur du son sur ce contenu, et les fichiers qu'il a demandés. */
  function engineOn(
    shown: Content,
    at: string | null | (() => { readonly place: string; readonly to?: string } | null) = null,
    decode: Promise<unknown> = Promise.resolve(),
    warn: (message: string) => void = () => undefined,
  ): {
    asked: string[];
    engine: ReturnType<typeof createAudioEngine>;
  } {
    const asked: string[] = [];
    const world = (): unknown => {
      if (at === null) return null;
      const here = typeof at === 'string' ? { place: at, to: undefined } : at();
      if (here === null) return null;
      const { place, to } = here;
      return { common: { place, travel: to === undefined ? null : { to } } };
    };
    const engine = createAudioEngine({
      host: fakeAudio().host,
      view: {
        content: shown,
        localIndex: () => 0,
        world,
        aim: () => null,
        onEvent: () => () => undefined,
      } as unknown as AudioEngineOptions['view'],
      tables,
      assetUrl: (file) => file,
      random: fakeRandom,
      cameraYaw: () => 0,
      warn,
      load: (url) => {
        asked.push(url);
        return decode.then(() => ({ duration: 1 }) as AudioBuffer);
      },
    });
    return { asked, engine };
  }
  const filesOf = (...ids: readonly string[]): ReadonlySet<string> =>
    new Set(Object.values(sounds).flatMap((s) => (ids.includes(s.system ?? '') ? s.files : [])));
  const street = filesOf('service', 'rue');

  it('chaque système tardif nommé par les sons est connu', () => {
    for (const { system } of Object.values(sounds))
      if (system !== undefined) expect(lateSystems()).toContain(system);
    expect(street.size).toBeGreaterThan(20);
  });

  it('à Aubrune, rien de la rue ni de la brasserie; à Hautefonte, tout, une fois', async () => {
    const places = { ...content.places };
    const { asked, engine } = engineOn({ ...content, places });
    await engine.ready();
    for (let i = 0; i < 5; i++) engine.frame(1 / 60);
    expect(asked.filter((file) => street.has(file))).toEqual([]);
    expect(asked).toContain('effets/rue-lire-1.ogg');
    // La ville arrive (ses lots sont lus pendant le trajet).
    const town = (await openHautefonte()).places.hautefonte;
    if (town === undefined) throw new Error('Hautefonte');
    Object.assign(places, { hautefonte: town });
    for (let i = 0; i < 5; i++) engine.frame(1 / 60);
    const late = asked.filter((file) => street.has(file));
    expect(new Set(late)).toEqual(street);
    expect(late).toHaveLength(street.size);
    engine.dispose();
  }, 60_000);

  it('partie reprise à Hautefonte: ses sons sont décodés avant la première image', async () => {
    const town = await openHautefonte();
    const gate = { open: (): void => undefined };
    const decode = new Promise<void>((resolve) => (gate.open = resolve));
    const { asked, engine } = engineOn(town, 'hautefonte', decode);
    let open = false;
    const opening = engine.readyToOpen().then(() => (open = true));
    expect(new Set(asked.filter((file) => street.has(file)))).toEqual(street);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(open).toBe(false);
    gate.open();
    await opening;
    expect(engine.stats().loaded).toBeGreaterThanOrEqual(street.size);
    engine.dispose();
  }, 60_000);

  it('fichiers qui n’arrivent pas: la partie s’ouvre quand même, à la borne', async () => {
    const town = await openHautefonte();
    vi.useFakeTimers();
    const said: string[] = [];
    const never = new Promise(() => undefined);
    const { engine } = engineOn(town, 'hautefonte', never, (message) => said.push(message));
    let open = false;
    void engine.readyToOpen().then(() => (open = true));
    await vi.advanceTimersByTimeAsync(LISTENING.table.townWaitSeconds * 1000 - 1);
    expect(open).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(open).toBe(true);
    expect(said).toEqual([
      'audio: sons de la ville pas prêts après 2 s, la partie s’ouvre sans eux',
    ]);
    vi.useRealTimers();
    engine.dispose();
  }, 60_000);

  it('partie à Aubrune, ville déjà visitée ou non: aucune attente de plus', async () => {
    for (const shown of [content, await openHautefonte()]) {
      const { engine } = engineOn(shown, 'aubrune', new Promise(() => undefined));
      await engine.readyToOpen();
      engine.dispose();
    }
  }, 60_000);

  /** Un duo qui voyage: `go` change le lieu de l'état, comme au départ du train. */
  async function traveller(from: string): Promise<{
    asked: string[];
    engine: ReturnType<typeof createAudioEngine>;
    go: (place: string, to?: string) => Promise<void>;
  }> {
    const state: { place: string; to?: string } = { place: from };
    const { asked, engine } = engineOn(await openHautefonte(), () => state);
    const go = async (place: string, to?: string): Promise<void> => {
      state.place = place;
      if (to === undefined) delete state.to;
      else state.to = to;
      engine.frame(1 / 60);
      await new Promise((resolve) => setTimeout(resolve, 0));
      engine.frame(1 / 60);
    };
    await engine.ready();
    return { asked, engine, go };
  }
  const town = filesOf('service', 'rue', 'tramway');
  const count = (asked: readonly string[]): number => asked.filter((file) => town.has(file)).length;

  it('ville déjà visitée, soirée à Aubrune: rien de la ville au lancement (RF06)', async () => {
    const { asked, engine } = await traveller('aubrune');
    engine.frame(1 / 60);
    expect(count(asked)).toBe(0);
    engine.dispose();
  }, 60_000);

  it('aller, retour, aller: chargés une fois par séjour, rendus au départ, rien ne s’accumule', async () => {
    const { asked, engine, go } = await traveller('aubrune');
    const alone = engine.stats().loaded;
    for (let stay = 1; stay <= 3; stay++) {
      await go('hautefonte');
      expect(count(asked)).toBe(stay * town.size);
      expect(engine.stats().loaded).toBe(alone + town.size);
      await go('hautefonte');
      expect(count(asked)).toBe(stay * town.size);
      await go('aubrune');
      expect(engine.stats().loaded).toBe(alone);
    }
    engine.dispose();
  }, 60_000);

  it('trajet passé d’un geste: demandés dès que l’un monte, là quand on descend', async () => {
    const { asked, engine, go } = await traveller('aubrune');
    const alone = engine.stats().loaded;
    await go('aubrune', 'hautefonte');
    expect(count(asked)).toBe(town.size);
    expect(engine.stats().loaded).toBe(alone + town.size);
    // Descendu du marchepied: rendus.
    await go('aubrune');
    expect(engine.stats().loaded).toBe(alone);
    engine.dispose();
  }, 60_000);

  it('reparti avant la fin du décodage: rien ne reste; revenu avant: rien n’est demandé deux fois', async () => {
    const gate = { open: (): void => undefined };
    const decode = new Promise<void>((resolve) => (gate.open = resolve));
    const state = { place: 'hautefonte' };
    const { asked, engine } = engineOn(await openHautefonte(), () => state, decode);
    for (const place of ['aubrune', 'hautefonte', 'aubrune']) {
      state.place = place;
      engine.frame(1 / 60);
    }
    expect(count(asked)).toBe(town.size);
    gate.open();
    await engine.ready();
    await new Promise((resolve) => setTimeout(resolve, 0));
    engine.frame(1 / 60);
    const launch = new Set(asked.filter((file) => !town.has(file)));
    expect(engine.stats().loaded).toBe(launch.size);
    engine.dispose();
  }, 60_000);

  it('lecture ratée une fois: redemandée, et le son revient; perdue pour de bon: dite une fois (VQ05)', async () => {
    const [shaky, dead] = ['effets/rue-lire-1.ogg', 'effets/rue-lire-2.ogg'];
    const { retrySeconds } = LISTENING.table;
    const asked: Record<string, number> = {};
    const said: string[] = [];
    const engine = createAudioEngine({
      host: fakeAudio().host,
      view: {
        content,
        localIndex: () => null,
        world: () => null,
        aim: () => null,
        onEvent: () => () => undefined,
      } as unknown as AudioEngineOptions['view'],
      tables,
      assetUrl: (file) => file,
      random: fakeRandom,
      cameraYaw: () => 0,
      warn: (message) => said.push(message),
      load: (url) => {
        asked[url] = (asked[url] ?? 0) + 1;
        const lost = url === dead || (url === shaky && asked[url] === 1);
        return lost ? Promise.reject(new Error('lu trop tôt')) : Promise.resolve({} as AudioBuffer);
      },
    });
    await engine.ready();
    expect(engine.stats().missing).toEqual([shaky, dead]);
    const pass = async (seconds: number): Promise<void> => {
      engine.frame(seconds);
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    await pass((retrySeconds[0] ?? 0) - 0.1);
    expect(asked[shaky]).toBe(1);
    await pass(0.2);
    expect(asked[shaky]).toBe(2);
    expect(engine.stats().missing).toEqual([dead]);
    for (const wait of retrySeconds) await pass(wait + 0.1);
    for (let i = 0; i < 5; i++) await pass(60);
    expect(asked[dead]).toBe(1 + retrySeconds.length);
    expect(asked[shaky]).toBe(2);
    expect(said.filter((message) => message.includes(dead))).toEqual([
      `audio: fichier illisible: ${dead} (Error: lu trop tôt)`,
      `audio: fichier perdu après ${String(1 + retrySeconds.length)} essais: ${dead}`,
    ]);
    expect(engine.stats().missing).toEqual([dead]);
    engine.dispose();
  });

  it('invité dont l’état tarde: la partie s’ouvre, le journal le dit, les sons suivent l’état', async () => {
    const said: string[] = [];
    const shown = await openHautefonte();
    const places: Content['places'] = {};
    const state: { at: { place: string } | null } = { at: null };
    const { asked, engine } = engineOn(
      { ...shown, places },
      () => state.at,
      undefined,
      (message) => said.push(message),
    );
    await engine.readyToOpen();
    expect(said).toEqual([
      'audio: état de la partie pas encore là, ses sons se chargeront avec lui',
    ]);
    engine.frame(1 / 60);
    expect(asked.filter((file) => street.has(file))).toEqual([]);
    Object.assign(places, shown.places);
    state.at = { place: 'hautefonte' };
    engine.frame(1 / 60);
    expect(new Set(asked.filter((file) => street.has(file)))).toEqual(street);
    engine.dispose();
  }, 60_000);

  it('ce qui quitte le lancement se mesure en octets', () => {
    const bytes = (files: Iterable<string>): number =>
      [...files].reduce(
        (sum, file) =>
          sum +
          statSync(fileURLToPath(new URL(`../assets/commun/son/${file}`, import.meta.url))).size,
        0,
      );
    const launch = new Set(
      Object.values(sounds).flatMap((s) => (s.system === undefined ? s.files : [])),
    );
    process.stdout.write(
      `effets au lancement: ${String(bytes(launch))} octets; tardifs: service ${String(bytes(filesOf('service')))}, rue ${String(bytes(filesOf('rue')))}, tramway ${String(bytes(filesOf('tramway')))}\n`,
    );
    for (const file of street) expect(launch.has(file), file).toBe(false);
  });
});
