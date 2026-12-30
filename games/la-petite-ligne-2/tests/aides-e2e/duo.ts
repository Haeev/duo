// Aides des parcours de recette à deux (Playwright): deux contextes reliés par `servir` (hôte et
// invité, comme le Mac et le PC), la sonde du jeu (`?sonde=1`, `src/plateforme/sonde-essai.ts`)
// et les captures aux moments clés.
import { appendFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Browser, type BrowserContext, type Frame, type Page } from '@playwright/test';
import { TRIP_SETTINGS } from '../../src/rendu/voyage/reglages';
import { startServer, type Serveur } from './serveur';

/** Dossier des captures (`LPL2_CAPTURES` pour le changer). */
export const CAPTURES = process.env.LPL2_CAPTURES ?? join(tmpdir(), 'lpl2-captures');

/**
 * Plus long noir admis (s) une fois le lieu construit (« jeu prêt »): le délai du jeu, son fondu, et
 * une image longue. Le temps de chargement d'avant dépend de la machine: écrit dans les mesures, il
 * n'est pas jugé ici (à relever chez le client, touche F9).
 */
const LONGEST_DARK = TRIP_SETTINGS.holdSeconds + TRIP_SETTINGS.fadeSeconds + 3;

export type Need = 'hunger' | 'sleep' | 'hygiene';

/** Ce que la sonde rend du monde: seuls les champs lus par les parcours sont typés. */
export interface ProbeWorld {
  readonly tick: number;
  readonly minutes: number;
  readonly common: {
    readonly phase: string;
    readonly place: string;
    readonly day: number;
    readonly chest: number;
    readonly travel: {
      readonly to: string;
      readonly boarded: readonly [boolean, boolean];
      /** Chaque machine a chargé le lieu d'arrivée. */
      readonly loaded?: readonly [boolean, boolean];
      /** Pas du départ (trajet) puis de l'arrivée (descente); `null` tant qu'on monte. */
      readonly since?: number | null;
      readonly skip?: readonly [boolean, boolean];
    } | null;
    readonly story?: {
      readonly scene?: {
        readonly id: string;
        readonly beat?: number;
        /** Pas où le temps en cours a commencé. */
        readonly since?: number;
        /** Pas de la première lecture du temps en cours. */
        readonly readAt?: number;
      } | null;
    } | null;
  };
  readonly players: readonly ProbePlayer[];
  readonly progress?: {
    /** Faits retenus (dont `joueurs.apparence.j<n>`: l'apparence de ce joueur est révélée). */
    readonly memory?: Readonly<Record<string, { readonly v: unknown } | undefined>>;
    readonly quests: Readonly<
      Record<
        string,
        { readonly step: string; readonly done: boolean; readonly passed?: readonly string[] }
      >
    >;
  };
  readonly places: Readonly<
    Record<
      string,
      | {
          readonly ground?: readonly { readonly item: string }[];
          /** État des briques des meubles: qui est assis (`sit`) ou couché (`sleep`), par place. */
          readonly objects?: Readonly<
            Record<
              string,
              {
                readonly sit?: readonly (number | null)[];
                readonly sleep?: readonly (number | null)[];
              }
            >
          >;
          readonly villagers?: Readonly<
            Record<
              string,
              {
                readonly body: { readonly x: number; readonly y: number };
                readonly life?: { readonly presence?: string };
              }
            >
          >;
        }
      | undefined
    >
  >;
}

export interface ProbePlayer {
  readonly member: string;
  readonly name: string;
  /** Apparence composée dans l'éditeur, `null` tant qu'il n'a rien validé. */
  readonly look?: unknown;
  readonly money: number;
  readonly body: { readonly x: number; readonly y: number; readonly facing: number };
  readonly needs: Readonly<Record<Need, number>>;
  readonly tiers: Readonly<Record<Need, string>>;
  readonly toolbar: readonly ({ readonly item: string; readonly count: number } | null)[];
  /** Case de la barre en main, `null`: rien. */
  readonly selected: number | null;
  readonly bag: { readonly id: string } | null;
  readonly gesture: { readonly clip: string; readonly target: string | null } | null;
  readonly talk: { readonly villager: string; readonly node: string } | null;
  readonly aim: string | null;
}

/** Une machine: sa page de faux hôte et le cadre du jeu. */
export interface Side {
  readonly who: 'hôte' | 'invité';
  readonly page: Page;
  game(): Frame;
  world(): Promise<ProbeWorld | null>;
  local(): Promise<number>;
  aim(player: number): Promise<{ id?: string; verb?: string; refusal?: string | null } | null>;
  /** Appuie une touche (code physique) dans le jeu de cette machine. */
  press(code: string, holdMs?: number): Promise<void>;
  /** Attend l’image éclairée chez les deux, et borne le dernier noir de chacun. */
  untilLit(): Promise<void>;
  shot(name: string): Promise<string>;
}

export interface Duo {
  readonly host: Side;
  readonly guest: Side;
  readonly contexts: readonly [BrowserContext, BrowserContext];
  readonly errors: string[];
  /** Le faux hôte de ce démarrage (pour une reprise). */
  readonly server: Serveur;
  /** Hôte seulement: place un joueur (index du monde). */
  teleport(player: number, x: number, y: number, facing?: number): Promise<void>;
  setNeed(player: number, need: Need, value: number): Promise<void>;
  setMinutes(minutes: number): Promise<void>;
  /** Attend une condition sur le monde vu par `side`, en relisant toutes les 250 ms. */
  until(
    side: Side,
    label: string,
    predicate: (w: ProbeWorld) => boolean,
    timeoutMs?: number,
  ): Promise<ProbeWorld>;
  close(): Promise<void>;
}

interface WindowWithProbe {
  __lplSonde?: {
    world(): unknown;
    local(): number | null;
    aim(player: number): unknown;
    teleport(p: number, x: number, y: number, f?: number): boolean;
    setNeed(p: number, n: Need, v: number): boolean;
    setMinutes(m: number): boolean;
  };
}

/** Ce que le guetteur du noir relève dans la page du jeu. */
interface DarkWatch {
  readonly lit: boolean;
  /**
   * Plus long noir depuis la dernière lecture (ms), compté depuis que le lieu est construit: une
   * porte passée après une longue ouverture ne l'efface pas.
   */
  readonly dark: number;
  /** Chargement d'avant ce noir (ms): du jeu montré par Duo, ou de l'image éteinte, au lieu construit. */
  readonly loading: number;
}

/**
 * Guette le noir dans la page du jeu, image après image: `untilLit`, appelé tard, n'en verrait que
 * la fin (JG07).
 */
function watchTheDark(): void {
  if (window === window.top) return;
  const watch = { lit: false, dark: 0, loading: 0 };
  let loading = 0;
  (window as unknown as { __noir: typeof watch }).__noir = watch;
  let since = 0;
  let shown = false;
  let place: string | null = null;
  // Jeu servi par une autre origine (le tramway, par Vite): la page de Duo ne se lit pas, on compte
  // dès l'ouverture du cadre.
  let parentPage: Document | null = null;
  try {
    parentPage = window.parent.document;
  } catch {
    parentPage = null;
  }
  const look = (): void => {
    const probe = (
      window as unknown as { __lplSonde?: { lit(): boolean; placeId(): string | null } }
    ).__lplSonde;
    const lit = probe?.lit() ?? false;
    const built = probe?.placeId() ?? null;
    const now = performance.now();
    if (!shown) {
      since = now;
      shown =
        parentPage === null ||
        parentPage.querySelector<HTMLElement>('.vue')?.dataset.statut === 'running';
    }
    if (!lit && watch.lit) {
      since = now;
      loading = 0;
    }
    // « Jeu prêt »: la première image qui suit la construction du lieu. Le noir se compte de là.
    if (built !== null && built !== place) {
      loading = now - since;
      since = now;
      place = built;
    }
    if ((!lit || !watch.lit) && now - since >= watch.dark) {
      watch.dark = now - since;
      watch.loading = loading;
    }
    watch.lit = lit;
    requestAnimationFrame(look);
  };
  look();
}

function gameFrame(page: Page): Frame {
  const frame = page.frames().find((f) => f.url().includes('/jeu/'));
  if (frame === undefined) throw new Error('cadre du jeu absent');
  return frame;
}

function side(page: Page, who: 'hôte' | 'invité', slug: string): Side {
  mkdirSync(CAPTURES, { recursive: true });
  return {
    who,
    page,
    game: () => gameFrame(page),
    async world() {
      return (await gameFrame(page).evaluate(
        () => (window as unknown as WindowWithProbe).__lplSonde?.world() ?? null,
      )) as ProbeWorld | null;
    },
    async local() {
      return (
        (await gameFrame(page).evaluate(
          () => (window as unknown as WindowWithProbe).__lplSonde?.local() ?? null,
        )) ?? -1
      );
    },
    async aim(player) {
      const aim: unknown = await gameFrame(page).evaluate(
        (p) => (window as unknown as WindowWithProbe).__lplSonde?.aim(p) ?? null,
        player,
      );
      return aim as { id?: string; verb?: string; refusal?: string | null } | null;
    },
    async press(code, holdMs = 120) {
      // Le clavier de la page va au cadre qui a le focus: on le donne au jeu de cette machine.
      await gameFrame(page).evaluate(() => {
        window.focus();
        document.body.focus();
      });
      const key = KEY_OF[code] ?? code;
      await page.keyboard.down(key);
      await page.waitForTimeout(holdMs);
      await page.keyboard.up(key);
    },
    async untilLit() {
      const read = (): Promise<DarkWatch> =>
        gameFrame(page).evaluate(
          () =>
            (window as unknown as { __noir?: DarkWatch }).__noir ?? {
              lit: false,
              dark: 0,
              loading: 0,
            },
        );
      await expect
        .poll(async () => (await read()).lit, {
          message: `image éclairée (${who})`,
          timeout: 60_000,
          intervals: [100],
        })
        .toBe(true);
      // Lu, donc jugé: le prochain compte repart de zéro.
      const watch = await gameFrame(page).evaluate(() => {
        const live = (window as unknown as { __noir: { dark: number; loading: number } }).__noir;
        const seen = { dark: live.dark, loading: live.loading };
        live.dark = 0;
        live.loading = 0;
        return seen;
      });
      const seconds = watch.dark / 1000;
      appendFileSync(
        join(CAPTURES, 'mesures.txt'),
        `${slug} (${who}): chargement de ${(watch.loading / 1000).toFixed(1)} s, puis noir de ${seconds.toFixed(1)} s\n`,
      );
      expect(
        seconds,
        `le noir est borné une fois le lieu construit: délai, fondu, une image longue (${who})`,
      ).toBeLessThan(LONGEST_DARK);
    },
    async shot(name) {
      const path = join(CAPTURES, `${slug}-${name}.png`);
      await page.screenshot({ path });
      return path;
    },
  };
}

/**
 * Touches Playwright pour les codes physiques: Playwright tape par `key` en QWERTY US, ce qui
 * donne le bon `KeyboardEvent.code` (KeyW est la touche Z d'un AZERTY).
 */
const KEY_OF: Readonly<Record<string, string>> = {
  KeyW: 'w',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
  KeyQ: 'q',
  KeyE: 'e',
  KeyC: 'c',
  KeyG: 'g',
  KeyX: 'x',
  Space: ' ',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Digit1: '1',
  Digit2: '2',
};

/** L'un héberge, l'autre rejoint; renvoie quand les deux jeux tournent et que la sonde répond. */
export interface StartOptions {
  /**
   * Sauvegarde de départ (`tests/aides-e2e/fabrique-sauvegardes.prep.ts`). Absente: la gare
   * d'essai (`essai-gare`, terrain des règles); `null`: vraie partie neuve (le prologue).
   */
  readonly save?: string | null;
  /** Appelés avant la première navigation (écoute de la WebSocket, fichiers retenus ou refusés). */
  readonly onHostPage?: (page: Page) => void | Promise<void>;
  readonly onGuestPage?: (page: Page) => void | Promise<void>;
  /**
   * Reprise (quitter puis reprendre): faux hôte et dossier de données d'un démarrage précédent.
   * L'accueil propose alors « Héberger et continuer ». Le faux hôte n'est pas arrêté par `close`
   * (`keepServer`), c'est à l'appelant de le faire.
   */
  readonly server?: Serveur;
  readonly keepServer?: boolean;
  /** Page d'accueil du faux hôte (`/` par défaut), avec ses options d'adresse. */
  readonly home?: string;
  /** Faux: le jeu est lancé sans la sonde, comme chez un vrai joueur (aucune lecture du monde). */
  readonly probe?: boolean;
  /**
   * Faux: n'attend pas le premier état chez l'invité (jeux incompatibles: l'invité n'en reçoit
   * jamais, la partie s'arrête avant de démarrer). La sonde de l'hôte est attendue quand même.
   */
  readonly guestWorld?: boolean;
}

/** Profils fixes: ceux d'une sauvegarde de départ (les joueurs sont reconnus par leur identifiant). */
const PROFILES = [
  { id: 'membre-a', name: 'Alix', color: 'orb' },
  { id: 'membre-b', name: 'Noa', color: 'crescent' },
] as const;

export async function startDuo(
  browser: Browser,
  slug: string,
  options: StartOptions = {},
): Promise<Duo> {
  const { onHostPage, onGuestPage } = options;
  const resumed = options.server !== undefined;
  const save = options.save === undefined ? 'essai-gare' : (options.save ?? undefined);
  // Un faux hôte à soi (port et dossier de données propres): chaque parcours part d'une partie
  // connue, quoi qu'aient laissé les parcours précédents.
  const server: Serveur = options.server ?? (await startServer(save));
  const baseURL = server.url;
  const contexts = [
    await browser.newContext({ baseURL }),
    await browser.newContext({ baseURL }),
  ] as const;
  for (const [i, ctx] of contexts.entries())
    await ctx.addInitScript((profile) => {
      if (window === window.top)
        localStorage.setItem('duo-sdk-dev:profil', JSON.stringify(profile));
    }, PROFILES[i] ?? PROFILES[0]);
  for (const ctx of contexts) await ctx.addInitScript(watchTheDark);
  // Le faux hôte ouvre `/jeu/` sans paramètre: une redirection y ajoute la sonde.
  for (const ctx of options.probe === false ? [] : contexts)
    await ctx.route(
      (url) => url.pathname === '/jeu/' && url.search === '',
      (route) => route.fulfill({ status: 302, headers: { location: '/jeu/?sonde=1' } }),
    );
  const pages = [await contexts[0].newPage(), await contexts[1].newPage()] as const;
  const errors: string[] = [];
  pages.forEach((page, i) => {
    const who = i === 0 ? 'hôte' : 'invité';
    page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().startsWith('Failed to load resource'))
        errors.push(`${who} console: ${m.text()}`);
    });
  });
  const [hostPage, guestPage] = pages;
  await onHostPage?.(hostPage);
  await onGuestPage?.(guestPage);
  const home = options.home ?? '/';
  await hostPage.goto(home);
  await hostPage.getByLabel('Ton pseudo').fill('Alix');
  await hostPage
    .getByRole('button', {
      name: save === undefined && !resumed ? 'Héberger' : 'Héberger et continuer',
      exact: true,
    })
    .click();
  await guestPage.goto(home);
  await guestPage.getByLabel('Ton pseudo').fill('Noa');
  await guestPage.getByRole('button', { name: 'Rejoindre' }).click();
  for (const page of pages)
    await expect(page.locator('.vue')).toHaveAttribute('data-statut', 'running', {
      timeout: 60_000,
    });
  const alone = [side(hostPage, 'hôte', slug), side(guestPage, 'invité', slug)] as const;
  // L'image éclairée chez les deux: un geste de l'un compte souvent sur ce que l'autre voit.
  const untilLit = async (): Promise<void> => {
    await Promise.all(
      alone.map(async (one) => {
        await one.untilLit();
      }),
    );
  };
  const [host, guest] = [
    { ...alone[0], untilLit },
    { ...alone[1], untilLit },
  ] as const;
  /** Appelle une méthode de réglage de la sonde chez l'hôte (seule machine qui fait autorité). */
  const hostProbe = async (
    method: 'teleport' | 'setNeed' | 'setMinutes',
    args: readonly unknown[],
  ): Promise<void> => {
    const ok = await host.game().evaluate(
      ([m, a]) => {
        const probe = (window as unknown as WindowWithProbe).__lplSonde as
          Record<string, (...x: unknown[]) => boolean> | undefined;
        return probe?.[m]?.(...a) ?? false;
      },
      [method, args] as const,
    );
    if (!ok) throw new Error(`sonde de l’hôte: ${method} refusé`);
  };
  /**
   * Un déplacement d'un coup éteint la vue comme une porte, et l'action donnée là est oubliée (JK03):
   * on attend que cette machine l'ait vu, puis que son image soit revenue.
   */
  const afterJump = async (one: Side, player: number, x: number, y: number): Promise<void> => {
    const late = await one.game().evaluate(
      async ({ player, x, y }): Promise<string | null> => {
        interface Probe {
          lit(): boolean;
          world(): { players: { body: { x: number; y: number } }[] } | null;
        }
        const probe = (window as unknown as { __lplSonde?: Probe }).__lplSonde;
        const image = (): Promise<number> => new Promise((done) => requestAnimationFrame(done));
        const seen = (): boolean => {
          const body = probe?.world()?.players[player]?.body;
          return body !== undefined && Math.hypot(body.x - x, body.y - y) < 0.5;
        };
        const started = performance.now();
        while (!seen() && performance.now() - started < 10_000) await image();
        for (let i = 0; i < 2; i++) await image();
        if (!seen()) return 'le déplacement ne se voit pas après 10 s';
        while (probe?.lit() === false && performance.now() - started < 60_000) await image();
        return probe?.lit() === false ? 'l’image est encore au noir après 60 s' : null;
      },
      { player, x, y },
    );
    if (late !== null)
      throw new Error(`déplacement du joueur ${String(player)} (${one.who}): ${late}`);
  };
  const duo: Duo = {
    host,
    guest,
    contexts,
    errors,
    async teleport(player, x, y, facing) {
      await hostProbe('teleport', [player, x, y, facing]);
      await Promise.all(
        [host, guest].map(async (one) => {
          await afterJump(one, player, x, y);
        }),
      );
    },
    setNeed: (player, need, value) => hostProbe('setNeed', [player, need, value]),
    setMinutes: (minutes) => hostProbe('setMinutes', [minutes]),
    async until(who, label, predicate, timeoutMs = 20_000) {
      const start = Date.now();
      for (;;) {
        const last = await who.world();
        if (last !== null && predicate(last)) return last;
        if (Date.now() - start > timeoutMs)
          throw new Error(
            `Délai dépassé (${who.who}): ${label}; phase ${last?.common.phase ?? '?'}, lieu ${last?.common.place ?? '?'}`,
          );
        await who.page.waitForTimeout(250);
      }
    },
    async close() {
      for (const ctx of contexts) await ctx.close();
      if (options.keepServer !== true) await server.close();
    },
    server,
  };
  // La sonde se charge par un import différé: attendre qu'elle réponde des deux côtés.
  if (options.probe !== false) {
    await duo.until(host, 'sonde de l’hôte', () => true);
    if (options.guestWorld !== false) await duo.until(guest, 'sonde de l’invité', () => true);
  }
  return duo;
}

/** Distance d'un joueur à un point. */
export function distance(p: ProbePlayer, x: number, y: number): number {
  return Math.hypot(p.body.x - x, p.body.y - y);
}

/**
 * Où se tenir pour monter dans le train, par lieu d'essai: à moins d'un mètre du poteau de quai
 * (brique `travel`) et dans le rayon du quai (`station.platformRadius`, 3 m autour du point
 * « quai »), côté quai. Se tenir de l'autre côté du poteau donne « Monter » barré, « Va sur le quai ».
 */
export const BOARDING: Readonly<
  Record<
    string,
    {
      readonly stand: readonly [{ x: number; y: number }, { x: number; y: number }];
      readonly facing: number;
    }
  >
> = {
  'essai-gare': {
    stand: [
      { x: 18.4, y: 4.1 },
      { x: 18.4, y: 4.9 },
    ],
    facing: Math.PI,
  },
  'essai-halte': {
    stand: [
      { x: 17.6, y: 4.1 },
      { x: 17.6, y: 4.9 },
    ],
    facing: 0,
  },
};
