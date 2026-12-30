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

describe('chargement', () => {
  /** Le moteur du son sur ce contenu, et les fichiers qu'il a demandés. */
  function engineOn(
    shown: Content,
    place: string | null = null,
    decode: Promise<unknown> = Promise.resolve(),
  ): {
    asked: string[];
    engine: ReturnType<typeof createAudioEngine>;
  } {
    const asked: string[] = [];
    const engine = createAudioEngine({
      host: fakeAudio().host,
      view: {
        content: shown,
        localIndex: () => 0,
        world: () => (place === null ? null : { common: { place } }),
        aim: () => null,
        onEvent: () => () => undefined,
      } as unknown as AudioEngineOptions['view'],
      tables,
      assetUrl: (file) => file,
      random: fakeRandom,
      cameraYaw: () => 0,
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
    expect(new Set(asked.filter((file) => street.has(file)))).toEqual(street);
    let open = false;
    const opening = engine.readyToOpen().then(() => (open = true));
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
    const { engine } = engineOn(town, 'hautefonte', new Promise(() => undefined));
    let open = false;
    void engine.readyToOpen().then(() => (open = true));
    await vi.advanceTimersByTimeAsync(LISTENING.table.townWaitSeconds * 1000 - 1);
    expect(open).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(open).toBe(true);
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
