// Midi pile (hautefonte/02, section 3): le service du midi à la Brasserie du Terminus, à deux
// navigateurs. Les tabliers se prennent, une commande se note, un plat se cuit et l'échange de
// postes se fait par de vrais appuis; chaque écran ne montre que son poste. Les moments longs à
// atteindre en rendu logiciel partent d'une sauvegarde faite par les deux robots
// (`tests/aides-e2e/fabrique-sauvegardes-midi.prep.ts`).
//
// Hautefonte n'est pas livrée: le parcours ne tourne que si le lieu est monté et ouvert dans
// `donnees/lieux/hautefonte/` (README de `donnees-src/lieux/hautefonte/`), puis le jeu fabriqué
// (`pnpm build`): c'est la vraie fabrication qui se joue, le lieu arrivant par ses lots (ADR 0029).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { createServer } from 'vite';
import { startDuo, type Duo, type ProbeWorld, type Side } from '../aides-e2e/duo';
import type * as Pilot from '../aides-e2e/pilote-service';
import { listenGuest, type Traffic } from '../aides-e2e/trafic';
import { agreedAim, aimAt, loadMapWithInteriors, settle, uiText, walk } from '../aides-e2e/contenu';
import {
  calibrateYaw,
  Journal,
  me,
  seats,
  standSpots,
  type Point,
  type Seat,
} from '../aides-e2e/prologue';

const ROOT = join(import.meta.dirname, '../..');
const SMALL = { width: 320, height: 180 } as const;
/** Écran de la machine de référence (points CSS). */
const REFERENCE = { width: 1536, height: 864 } as const;

test.use({ viewport: SMALL });
test.skip(
  !existsSync(join(ROOT, 'donnees/lieux/hautefonte/lieu.json')),
  'Hautefonte n’est pas montée dans donnees/ (lieu pas encore livré)',
);

test.beforeAll(() => {
  test.setTimeout(240_000);
  const made = spawnSync(
    'pnpm',
    [
      'exec',
      'vitest',
      'run',
      '--config',
      'tests/aides-e2e/vitest.prep.config.ts',
      'tests/aides-e2e/fabrique-sauvegardes-midi.prep.ts',
    ],
    { cwd: ROOT, encoding: 'utf8' },
  );
  if (made.status !== 0) throw new Error(`sauvegardes en échec:\n${made.stdout}\n${made.stderr}`);
});

interface ServiceProbe {
  readonly phase: string;
  readonly patience: number;
  readonly posts: readonly (string | null)[];
  readonly tables: readonly { readonly state: string }[];
  readonly clients: readonly { readonly table: number | null; readonly state: string }[];
  readonly tickets: readonly {
    readonly id: number;
    readonly dish: string;
    readonly plain: boolean;
    readonly garnished: boolean;
    readonly state: string;
  }[];
  readonly carry: readonly ({ readonly ticket?: number } | null)[];
  readonly swap: unknown;
  readonly tally: {
    readonly swaps: number;
    readonly served: number;
    readonly lost: number;
    readonly tips: number;
  };
}
const serviceOf = (w: ProbeWorld): ServiceProbe | undefined =>
  (w.places.hautefonte as { readonly service?: ServiceProbe } | undefined)?.service;

async function open(
  browser: Browser,
  save: string,
  onGuestPage?: (page: Page) => void,
): Promise<Duo> {
  const duo = await startDuo(browser, save, {
    save,
    ...(onGuestPage === undefined ? {} : { onGuestPage }),
  });
  await settle(duo, 'hautefonte', 18);
  return duo;
}

/** Capture à la taille de la machine de référence, le temps de l'image. */
async function shot(side: Side, name: string): Promise<void> {
  await side.page.setViewportSize(REFERENCE);
  await side.page.waitForTimeout(2500);
  await side.shot(name);
  await side.page.setViewportSize(SMALL);
}

const text = (side: Side, name: string): Promise<string> => uiText(side, `.lpl-service__${name}`);

test('les deux tabliers pris, le service s’ouvre: chacun son poste, chacun ses papiers', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-tabliers');
  const { host, guest } = duo;
  try {
    await host.press('Space');
    await expect
      .poll(() => text(guest, 'bandeau'), { timeout: 20_000 })
      .toContain('a pris la salle');
    await guest.press('Space');
    const opened = await duo.until(guest, 'service ouvert', (w) => serviceOf(w)?.phase === 'open');
    expect(serviceOf(opened)?.posts).toEqual(['salle', 'cuisine']);
    await expect.poll(() => text(host, 'tete'), { timeout: 20_000 }).toContain('Salle');
    await expect.poll(() => text(guest, 'tete'), { timeout: 20_000 }).toContain('Cuisine');
    await shot(host, 'ouverture-salle');
    await shot(guest, 'ouverture-cuisine');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('un client de bout en bout, au clavier: commande, plat, passe-plat, table', async ({
  browser,
}) => {
  test.setTimeout(400_000);
  // Seule la prise des tabliers est préparée: tout le cycle se joue aux touches.
  const duo = await open(browser, 'midi-tabliers');
  const { host, guest } = duo;
  const journal = new Journal('midi-cycle');
  const map = loadMapWithInteriors('hautefonte');
  const at = (id: string): Point => {
    const found = map.objects.find((o) => o.id === id);
    if (found === undefined) throw new Error(`meuble ${id}`);
    return found;
  };
  const [salle, cuisine] = await seats(duo);
  /** Se tourner vers un meuble jusqu'à le viser (un meuble où rien n'est à faire ne se vise pas). */
  const face = async (seat: Seat, id: string): Promise<void> => {
    expect(await aimAt(duo, seat, at(id), id, journal), id).toBe(true);
  };
  /** Chacun va à pied devant son meuble; `null`: il ne bouge pas. */
  const go = async (a: string | null, b: string | null): Promise<void> => {
    const world = await duo.host.world();
    if (world === null) throw new Error('monde absent');
    const near = (id: string | null, seat: Seat): Point | null => {
      if (id === null) return null;
      const here = me(world, seat).body;
      const spots = standSpots(map, at(id), 4);
      const gap = (p: Point): number => Math.hypot(p.x - here.x, p.y - here.y);
      return spots.reduce((x, y) => (gap(x) <= gap(y) ? x : y));
    };
    await walk(duo, journal, map, [near(a, salle), near(b, cuisine)], `${a ?? ''} ${b ?? ''}`, {
      passed: true,
    });
  };
  const state = async (): Promise<ServiceProbe> => {
    const world = await duo.host.world();
    const found = world === null ? undefined : serviceOf(world);
    if (found === undefined) throw new Error('service fini trop tôt');
    return found;
  };
  /** Appuie sur Espace jusqu'à ce que l'état réponde: un appui entre deux images se perd. */
  const act = async (side: Side, done: (s: ServiceProbe) => boolean): Promise<void> => {
    await expect
      .poll(
        async () => {
          if (done(await state())) return true;
          await side.press('Space');
          await side.page.waitForTimeout(500);
          return done(await state());
        },
        { timeout: 40_000, intervals: [300] },
      )
      .toBe(true);
  };
  try {
    await calibrateYaw(duo, journal);
    await go('brasserie-crochet-salle', 'brasserie-crochet-cuisine');
    await face(salle, 'brasserie-crochet-salle');
    await face(cuisine, 'brasserie-crochet-cuisine');
    await host.press('Space');
    await expect
      .poll(() => text(guest, 'bandeau'), { timeout: 20_000 })
      .toContain('a pris la salle');
    await guest.press('Space');
    await duo.until(guest, 'service ouvert', (w) => serviceOf(w)?.phase === 'open');
    // Salle: dresser la table 1 et prendre la commande de qui s'y assoit. La cuisine se place.
    const table = 'brasserie-table-3';
    await go(table, 'brasserie-cuisiniere-2');
    await face(salle, table);
    await act(host, (s) => s.tables[0]?.state !== 'bare');
    await duo.until(host, 'un client appelle', (w) =>
      (serviceOf(w)?.clients ?? []).some((c) => c.table === 1 && c.state === 'calling'),
    );
    await act(host, (s) => s.tickets.length > 0);
    const ticket = (await state()).tickets[0];
    if (ticket === undefined) throw new Error('aucun ticket');
    journal.log(`commande: ${ticket.dish}${ticket.plain ? ', sans garniture' : ''}`);
    await expect.poll(() => text(guest, 'cote')).toContain(String(ticket.id));
    expect(await text(host, 'cote')).toContain('Table 1');
    // Cuisine: le geste, la cuisson, l'assiette, la garniture s'il en faut une.
    const cold = ticket.dish === 'salade-de-radis';
    const mine = (s: ServiceProbe): ServiceProbe['tickets'][number] | undefined =>
      s.tickets.find((t) => t.id === ticket.id);
    const station = cold ? 'brasserie-plan-2' : 'brasserie-cuisiniere-2';
    await go('brasserie-passe-plat', cold ? station : null);
    // Trois feux côte à côte offrent le même ticket: le cuisinier vise celui qu'il a devant lui.
    const stoves = map.objects.filter((o) => o.type === 'cuisiniere').map((o) => o.id);
    const aimed = await aimAt(duo, cuisine, at(station), station, journal);
    const facing = (await agreedAim(duo, cuisine))?.id ?? '';
    expect(aimed || (!cold && stoves.includes(facing)), `vise « ${facing} »`).toBe(true);
    await act(guest, (s) => mine(s)?.state !== 'todo');
    journal.log('geste commencé');
    await act(guest, (s) => !['todo', 'gesture'].includes(mine(s)?.state ?? ''));
    journal.log('geste fini');
    await act(guest, (s) => mine(s)?.state === 'plated');
    journal.log('assiette dressée');
    if (!ticket.plain) {
      await go(null, 'brasserie-plan-2');
      await face(cuisine, 'brasserie-plan-2');
      await act(guest, (s) => mine(s)?.garnished === true);
    }
    await go(null, 'brasserie-passe-plat');
    await face(cuisine, 'brasserie-passe-plat');
    await act(guest, (s) => mine(s)?.state === 'pass');
    // Salle: elle prend le numéro crié et le porte à la bonne table.
    await expect.poll(() => text(host, 'pied')).toContain(String(ticket.id));
    await face(salle, 'brasserie-passe-plat');
    await act(host, (s) => s.carry[0]?.ticket === ticket.id);
    await go(table, null);
    await face(salle, table);
    await act(host, (s) => s.tally.served === 1);
    const end = await state();
    expect(end.tally).toMatchObject({ served: 1, lost: 0 });
    expect(end.tally.tips).toBeGreaterThan(0);
    // Toutes les marches ont abouti au clavier: aucune mise en place n'a dépanné le parcours.
    expect(journal.findings).toEqual([]);
    await shot(host, 'servi');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('en plein coup de feu: vignettes en salle, tickets en cuisine, numéro au passe', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-coup-de-feu');
  const { host, guest } = duo;
  try {
    await expect.poll(() => text(host, 'cote'), { timeout: 20_000 }).toContain('pour l');
    await expect.poll(() => text(guest, 'cote'), { timeout: 20_000 }).toMatch(/\d/);
    // La salle n'a jamais le nom d'un plat, la cuisine jamais un client ni une table.
    expect(await text(host, 'cote')).not.toMatch(/meunière|Soupe de|grillée|Tomates farcies/);
    expect(await text(guest, 'cote')).not.toMatch(/Table|pour l/);
    await shot(host, 'salle');
    await shot(guest, 'cuisine');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('au passe-plat: la salle prend l’assiette numérotée, la cuisine lance le plat suivant', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-passe');
  const { host, guest } = duo;
  try {
    await expect.poll(() => text(host, 'pied'), { timeout: 20_000 }).toMatch(/passe-plat\s*\d/);
    await shot(host, 'passe-plat');
    await host.press('Space');
    await expect.poll(() => text(host, 'main'), { timeout: 20_000 }).toMatch(/\d/);
    await guest.press('Space');
    await expect.poll(() => text(guest, 'geste'), { timeout: 20_000 }).toMatch(/^\d+\. /);
    await shot(guest, 'geste');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('mi-service: les deux casquettes se lèvent, les postes changent ensemble', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-mi-temps');
  const { host, guest } = duo;
  try {
    const raised = 'lève sa casquette';
    // Seule, la demande s'éteint au bout de cinq secondes, et rien ne change.
    await guest.page.setViewportSize(REFERENCE);
    await guest.page.waitForTimeout(1500);
    await host.press('Space');
    await expect.poll(() => text(guest, 'bandeau'), { timeout: 10_000 }).toContain(raised);
    await guest.shot('echange');
    await guest.page.setViewportSize(SMALL);
    const alone = await duo.until(guest, 'demande éteinte', (w) => serviceOf(w)?.swap === null);
    expect(serviceOf(alone)?.posts).toEqual(['salle', 'cuisine']);
    await host.press('Space');
    await expect.poll(() => text(guest, 'bandeau'), { timeout: 10_000 }).toContain(raised);
    await guest.press('Space');
    // L'annonce et la consigne du nouveau poste, chez les deux: l'hôte ne les recevait pas.
    await Promise.all(
      [host, guest].map((side) =>
        expect
          .poll(() => text(side, 'note'), { timeout: 10_000, intervals: [100] })
          .toContain('Casquettes échangées'),
      ),
    );
    await expect.poll(() => text(host, 'bandeau')).toContain('Tu vois les tickets');
    await expect.poll(() => text(guest, 'bandeau')).toContain('Tu vois les gens');
    const done = await duo.until(guest, 'échange fait', (w) => serviceOf(w)?.tally.swaps === 1);
    expect(serviceOf(done)?.posts).toEqual(['cuisine', 'salle']);
    await expect.poll(() => text(host, 'tete'), { timeout: 20_000 }).toContain('Cuisine');
    await shot(host, 'apres-echange');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('14 h: les pourboires sont comptés chez les deux', async ({ browser }) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-fin');
  try {
    // Léonce tend le visa d'abord (scène à deux); le compte des pourboires vient après elle.
    const { host, guest } = duo;
    await expect
      .poll(
        async () => {
          for (const side of [host, guest])
            if ((await text(side, 'fin')) === '') await side.press('Space');
          return (await text(host, 'fin')) !== '' && (await text(guest, 'fin')) !== '';
        },
        { timeout: 90_000, intervals: [1200] },
      )
      .toBe(true);
    expect(await text(guest, 'fin')).toMatch(/Fin du service.*Pourboires/s);
    await shot(guest, 'fin');
    await host.press('Space');
    await expect.poll(() => text(host, 'fin'), { timeout: 20_000 }).toBe('');
    // Le carnet montre les quatre lignes de visa, celle de Léonce cochée.
    await host.press('KeyC');
    await host.press('KeyE');
    await expect.poll(() => uiText(host, '.carnet'), { timeout: 20_000 }).toMatch(/visa/i);
    await shot(host, 'carnet');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('après le guichet, le carnet montre les deux buts ouverts et les quatre visas', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-deux-buts');
  const { host } = duo;
  try {
    await host.press('KeyC');
    await host.press('KeyE');
    const page = (): Promise<string> => uiText(host, '.carnet');
    await expect.poll(page, { timeout: 20_000 }).toContain('Monte voir l');
    expect(await page()).toContain('Fais le service du midi');
    expect(await page()).toContain('Le visa de la radio');
    await shot(host, 'carnet');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

// ---- Trois étoiles et au-delà (`etoiles-*`): les six types de clients, à deux navigateurs.

/** Le voile dit le pseudo de l'autre joueur: il n'a rien à faire sur une image versionnée. */
async function anonymous(side: Side): Promise<void> {
  for (const frame of side.page.frames())
    await frame.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '.lpl-service__voile-mot { visibility: hidden }';
      document.head.append(style);
    });
}

/** Le trafic branché à l'ouverture. */
function heard(traffic: Traffic | null): Traffic {
  if (traffic === null) throw new Error('trafic de l’invité non branché');
  return traffic;
}

async function openStars(
  browser: Browser,
  save: string,
  onGuestPage?: (page: Page) => void,
): Promise<Duo> {
  const duo = await open(browser, save, onGuestPage);
  await anonymous(duo.host);
  await anonymous(duo.guest);
  return duo;
}

// Le service entier, aux touches: étoile choisie au crochet, tabliers, commandes, cuisson, passe-plat,
// table, postes échangés, carte finale. Ce parcours garde des mécanismes, pas une performance: ici le
// jeu tourne à dix images par seconde et une touche de l'invité met près d'une seconde à agir, donc le
// nombre de clients servis ne dit rien du jeu. Qu'un service se réussisse est gardé par la simulation:
// à une étoile, 75 % des clients même par des débutants (`tests/longues/service-tenue.longue.ts`).
/** L'invité règle l'aide au plus haut dans son carnet, comme un joueur. */
async function askForHelp(guest: Side): Promise<void> {
  await guest.press('KeyC');
  const book = guest.game().locator('.lpl-ui .carnet');
  await expect(book).toBeVisible();
  await book.getByRole('tab', { name: 'Réglages' }).click();
  const row = book.locator('.reglage').filter({ hasText: 'Aide aux mini-jeux' });
  for (const level of ['Coup de pouce', 'Grand coup de pouce']) {
    await row.getByRole('button', { name: '+' }).click();
    await expect(row.locator('.reglage__valeur')).toHaveText(level);
  }
  await guest.press('KeyC');
  await expect(book).toBeHidden();
}

/**
 * Un service à une étoile, joué en entier aux touches, jusqu'à la carte de fin. Le déroulé gardé se
 * joue avec l'aide partagée (les clients patientent moitié plus): en rendu logiciel, huit images par
 * seconde et une seconde entre une touche de l'invité et l'hôte, une assiette partie à temps arrivait
 * devant une chaise vide. La mesure (`swift`) se joue sans aide.
 */
async function playOneStar(
  duo: Duo,
  journal: Journal,
  traffic: Traffic,
  swift?: Pilot.Swift,
): Promise<Awaited<ReturnType<typeof Pilot.playServiceByKeys>>> {
  const { host, guest } = duo;
  const vite = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  try {
    if (swift === undefined) await askForHelp(guest);
    await host.press('Space');
    await expect
      .poll(() => text(guest, 'bandeau'), { timeout: 20_000 })
      .toContain('Service à 3 étoiles');
    await host.press('ArrowLeft');
    await expect.poll(() => text(guest, 'bandeau')).toContain('Service à 2 étoiles');
    await host.press('ArrowLeft');
    await expect.poll(() => text(guest, 'bandeau')).toContain('Service à 1 étoile');
    await guest.press('Space');
    await duo.until(guest, 'service ouvert', (w) => serviceOf(w)?.phase === 'open');
    await duo.until(
      host,
      swift === undefined ? 'aide partagée au plus haut' : 'sans aide partagée',
      (w) => serviceOf(w)?.patience === (swift === undefined ? 1.5 : 1),
    );
    // Par Vite: le pilote lit la simulation, dont les réglages en JSON, que Playwright ne charge pas.
    const pilot = (await vite.ssrLoadModule('/tests/aides-e2e/pilote-service.ts')) as typeof Pilot;
    const done = await pilot.playServiceByKeys(
      duo,
      pilot.pilotContent(),
      await seats(duo),
      (line) => {
        journal.log(line);
      },
      traffic,
      swift,
    );
    for (const side of [host, guest])
      await expect
        .poll(() => text(side, 'fin'), { timeout: 60_000 })
        .toMatch(/Fin du service.*clients? servis? sur 8/s);
    const end = await text(host, 'fin');
    journal.log(end);
    return done;
  } finally {
    await vite.close();
  }
}

test('le déroulé complet d’un service aux touches: tabliers, postes échangés, carte finale', async ({
  browser,
}) => {
  test.setTimeout(900_000);
  let traffic: Traffic | null = null;
  const duo = await openStars(browser, 'etoiles-debut', (page) => {
    traffic = listenGuest(page, 1);
  });
  const { host } = duo;
  const journal = new Journal('etoiles-entier.txt');
  try {
    const done = await playOneStar(duo, journal, heard(traffic));
    // L'hôte ouvre en salle, l'invité y passe à l'échange: chacun y sert au moins un client, l'un
    // avant, l'autre après, et chacun pose au moins une assiette de l'autre côté.
    const [first, second] = done;
    const until = (acts: readonly string[]): readonly string[] =>
      acts.slice(0, acts.indexOf('swap'));
    const since = (acts: readonly string[]): readonly string[] =>
      acts.slice(acts.lastIndexOf('swap') + 1);
    for (const { acts } of done) expect(acts).toContain('swap');
    expect(until(first.acts), 'l’hôte sert avant l’échange').toContain('serve');
    expect(since(second.acts), 'l’invité sert après l’échange').toContain('serve');
    expect(until(second.acts), 'l’invité envoie une assiette').toContain('put-plate');
    expect(since(first.acts), 'l’hôte envoie une assiette').toContain('put-plate');
    // Un appui donné à l'arrêt agit toujours sur ce que montrait la bulle, chez l'un comme chez
    // l'autre (en marche: `tests/appui-invite-en-marche.test.ts`). Deux excuses: la cible n'était plus à faire (le client est parti), ou le meuble
    // proposait déjà autre chose (le jeu refuse exprès, la bulle clignote). La seconde, une fois par
    // service au plus: une bulle qui change souvent sous le doigt est un défaut du jeu.
    const lost = done.flatMap((d) => d.lost);
    expect(lost.filter((l) => l.why !== 'gone' && l.why !== 'changed')).toEqual([]);
    expect(lost.filter((l) => l.why === 'changed').length).toBeLessThanOrEqual(1);
    // Un refus de l'hôte que le pilote n'aurait pas compté est un appui perdu lui aussi.
    // Après la fermeture, la touche ne vise plus le service.
    const { refusals: all, presses, closed } = heard(traffic);
    const refusals = all.filter((r) => r.tick < (closed[0] ?? Infinity));
    expect(presses.length, 'le trafic de l’invité est écouté').toBeGreaterThan(5);
    journal.log(
      `refus reçus par l'invité: ${JSON.stringify(refusals)}; après la fermeture, comptés à part: ${JSON.stringify(all.slice(refusals.length))}`,
    );
    expect(refusals.length).toBeLessThanOrEqual(second.lost.length);
    await shot(host, 'etoiles-service-entier');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

// Mesure, pas garde: l'invité appuie dès que son écran le montre arrêté devant la bonne bulle, comme
// un vrai joueur. Chez l'hôte il peut glisser encore de deux pas (KF04, KF07). Ces appuis perdus se
// comptent au journal et ne font pas rougir le service; seul un parcours qui ne mesure rien échoue.
test('l’invité appuie dès l’arrêt à l’écran: appuis perdus comptés au journal', async ({
  browser,
}) => {
  test.setTimeout(900_000);
  let traffic: Traffic | null = null;
  const duo = await openStars(browser, 'etoiles-debut', (page) => {
    traffic = listenGuest(page, 1);
  });
  const journal = new Journal('etoiles-appui-des-l-arret.txt');
  try {
    const seen = heard(traffic);
    const swift: Pilot.Swift = { pressed: [] };
    await playOneStar(duo, journal, seen, swift);
    const lost = swift.pressed.filter((p) => p.refusal !== null || !p.answered);
    journal.log(
      `dès l'arrêt: ${String(swift.pressed.length)} appuis, ${String(lost.length)} perdus`,
    );
    expect(swift.pressed.length).toBeGreaterThan(5);
    expect(seen.presses.length).toBeGreaterThan(5);
    expect(seen.seen.size).toBeGreaterThan(1000);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('pendant le service, chacun porte le tablier de son poste', async ({ browser }) => {
  test.setTimeout(240_000);
  const duo = await openStars(browser, 'etoiles-tabliers');
  try {
    await shot(duo.host, 'etoiles-tablier-salle');
    await shot(duo.guest, 'etoiles-tablier-cuisine');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('trois étoiles, salle et cuisine: la dame, son copieur, le couple; puis le pressé et le critique', async ({
  browser,
}) => {
  test.setTimeout(400_000);
  const first = await openStars(browser, 'etoiles-couple');
  try {
    await expect.poll(() => text(first.host, 'tete'), { timeout: 20_000 }).toContain('★★★☆☆');
    await expect
      .poll(() => text(first.host, 'cote'), { timeout: 20_000 })
      .toContain('la même chose que la dame au chapeau');
    expect(await text(first.host, 'cote')).toContain('imposé');
    await shot(first.host, 'etoiles-salle-couple');
    expect(first.errors).toEqual([]);
  } finally {
    await first.close();
  }
  const second = await openStars(browser, 'etoiles-presse');
  try {
    await expect
      .poll(() => text(second.guest, 'cote'), { timeout: 20_000 })
      .toContain('changé d’avis');
    await shot(second.host, 'etoiles-salle-presse');
    await shot(second.guest, 'etoiles-cuisine');
    expect(second.errors).toEqual([]);
  } finally {
    await second.close();
  }
});

test('l’assiette oubliée se prend au passe-plat, deux tickets du même plat partent d’un geste', async ({
  browser,
}) => {
  test.setTimeout(400_000);
  const bell = await openStars(browser, 'etoiles-cloche');
  try {
    await expect.poll(() => text(bell.host, 'pied'), { timeout: 20_000 }).toContain('cloche');
    await bell.host.press('Space');
    await expect
      .poll(() => text(bell.host, 'main'), { timeout: 20_000 })
      .toContain('assiette oubliée');
    await shot(bell.host, 'etoiles-cloche');
    expect(bell.errors).toEqual([]);
  } finally {
    await bell.close();
  }
  const double = await openStars(browser, 'etoiles-double');
  try {
    await double.guest.press('Space');
    await expect
      .poll(() => text(double.guest, 'geste'), { timeout: 20_000 })
      .toMatch(/^\d+ et \d+\. /);
    await shot(double.guest, 'etoiles-double');
    expect(double.errors).toEqual([]);
  } finally {
    await double.close();
  }
});

test('la fin d’un service à trois étoiles: la Gazette, et la quatrième étoile', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await openStars(browser, 'etoiles-fin');
  try {
    for (const side of [duo.host, duo.guest])
      await expect.poll(() => text(side, 'fin'), { timeout: 90_000 }).toMatch(/Gazette/);
    expect(await text(duo.guest, 'fin')).toContain('4 étoiles');
    await shot(duo.host, 'etoiles-fin');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('la soirée spéciale: le toast de Léonce', async ({ browser }) => {
  test.setTimeout(240_000);
  const duo = await openStars(browser, 'etoiles-fete');
  try {
    const toast = duo.until(
      duo.host,
      'toast porté',
      (w) => (serviceOf(w) as { readonly toasted?: boolean } | undefined)?.toasted === true,
    );
    // Après l'échange de mi-service: c'est l'invité qui voit la salle.
    await duo.guest.page.setViewportSize(REFERENCE);
    await toast;
    await expect.poll(() => text(duo.guest, 'cri'), { timeout: 10_000 }).toMatch(/toast|verres/);
    await duo.guest.shot('etoiles-fete');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
