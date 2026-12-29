// KC01, KC02: l'appui de l'invité derrière 150 ms de réseau, avec le vrai hôte, le vrai invité et les
// vraies commandes. Une pile devant une porte: chacun son tour la prend, et l'invité appuie encore.
import { describe, expect, it } from 'vitest';
import { createShownTarget } from '../src/entrees/cible-montree';
import { createControls } from '../src/entrees/commandes';
import { createGuest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import type { GameView } from '../src/session';
import { aimOf } from '../src/simulation/briques/visee';
import { interiorAt } from '../src/simulation/lieux/portes';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import { MEMBERS, newSim } from './aides';
import { contentWith } from './aides-l3';
import { createVirtualLink, memoryLog } from './aides-reseau';

const LATENCY_MS = 150;
const CONTENT = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
function aubrune(): NonNullable<(typeof CONTENT.places)[string]> {
  const place = CONTENT.places.aubrune;
  if (place === undefined) throw new Error('Aubrune absente');
  return place;
}
const PLACE = aubrune();
const seuil = PLACE.map.doors?.['maison-rdc-porte'] ?? { x: 0, y: 0 };
const PILE = 'sol-901';
const PORTE = 's-maison-rdc-porte';

interface Banc {
  /** Un pas des deux machines; `appui`: l'invité appuie à ce pas. */
  pas(appui?: boolean): void;
  /** Avance jusqu'au pas où l'étiquette de l'invité passe à la porte. */
  jusquaLaPorte(): void;
  attend(secondes: number): void;
  /** Ce que montre la bulle de l'invité. */
  bulle(): string | null;
  /** Les refus reçus par l'invité pour lui-même. */
  readonly refus: string[];
  dehors(): boolean;
  hotePrend(): void;
}

function banc(nomme: boolean): Banc {
  const sim = newSim(CONTENT);
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
  for (const player of [0, 1] as const)
    sim.world.players[player].body = {
      x: seuil.x - (player === 1 ? 0.4 : 1),
      y: seuil.y,
      facing: 0,
      speed: 0,
    };
  sim.world.places.aubrune?.ground.push({
    id: 901,
    stack: { item: 'bois', count: 1 },
    x: seuil.x - 0.1,
    y: seuil.y,
  });
  let now = 0;
  const link = createVirtualLink(
    { latencyMs: LATENCY_MS, jitterMs: 0, lossPercent: 0 },
    11,
    () => now,
  );
  const host = createHost(sim, link.host, memoryLog(), 0);
  const guest = createGuest(CONTENT, link.guest, MEMBERS[1].id, { now: () => now });
  host.sendAll();
  const refus: string[] = [];
  guest.onEvent((event) => {
    if (event.type === 'refused' && event.player === 1) refus.push(event.reason);
  });
  const view = {
    content: CONTENT,
    world: () => guest.world(),
    localIndex: () => 1,
    aim: (player: 0 | 1) => {
      const world = guest.world();
      return world === null ? null : aimOf({ content: CONTENT, world }, player);
    },
    send: (intent: Parameters<GameView['send']>[0]) => {
      guest.queueIntent(intent);
    },
  } as unknown as GameView;
  let presse = false;
  const controls = createControls({
    input: {
      isDown: () => false,
      wasPressed: (action: string) => action === 'act' && presse,
      pointer: { right: false, movementX: 0, wheel: 0 },
    } as never,
    view,
    now: () => now,
    ...(nomme ? { shownTarget: createShownTarget(view) } : {}),
  });
  let seq = 0;
  const b: Banc = {
    pas(appui = false) {
      now += 1000 / SIM_HZ;
      link.deliver(now);
      presse = appui;
      host.step(idleInput(seq++));
      guest.step(controls.step());
    },
    jusquaLaPorte() {
      for (let i = 0; i < 3 * SIM_HZ && b.bulle() !== PORTE; i++) b.pas();
      expect(b.bulle()).toBe(PORTE);
    },
    attend(secondes) {
      for (let i = 0; i < Math.round(secondes * SIM_HZ); i++) b.pas();
    },
    bulle: () => view.aim(1)?.id ?? null,
    refus,
    dehors: () => {
      const { x, y } = sim.world.players[1].body;
      return interiorAt(PLACE, x, y) === null;
    },
    hotePrend() {
      host.queueLocal({ type: 'act', tick: sim.world.tick });
    },
  };
  b.attend(1.5);
  expect([b.bulle(), b.dehors()]).toEqual([PILE, false]);
  return b;
}

/** L'invité (ou l'hôte) prend la pile; l'invité appuie `delai` s après l'avoir vue disparaître. */
function appuiApres(qui: 'invité' | 'hôte', delai: number, nomme = true): [string[], boolean] {
  const b = banc(nomme);
  if (qui === 'invité') b.pas(true);
  else b.hotePrend();
  b.jusquaLaPorte();
  b.attend(delai);
  expect(b.bulle()).toBe(PORTE);
  b.pas(true);
  b.attend(1);
  return [b.refus, b.dehors()];
}

describe(`invité derrière ${String(LATENCY_MS)} ms`, () => {
  it('KC01: un double appui pendant son propre ramassage ne dit jamais « Plus là »', () => {
    for (const ecart of [0.1, 0.2, 0.3, 0.4, 0.5]) {
      const b = banc(true);
      b.pas(true);
      b.attend(ecart);
      b.pas(true);
      b.attend(1.5);
      expect([ecart, b.refus.includes('gone'), b.dehors()]).toEqual([ecart, false, false]);
    }
  });

  it('l’hôte a pris la pile que son écran montre encore: « Plus là », et on ne sort pas', () => {
    const b = banc(true);
    b.hotePrend();
    // La prise est faite chez l'hôte, pas encore vue ici.
    b.attend(CONTENT.settings.gestures.pickSeconds + 0.05);
    expect(b.bulle()).toBe(PILE);
    b.pas(true);
    b.attend(1);
    expect([b.refus, b.dehors()]).toEqual([['gone'], false]);
  });

  it('KC02: juste après le changement affiché, puis à 0,2 s, l’appui se perd: on ne sort pas', () => {
    for (const delai of [0, 0.1, 0.2]) {
      expect([delai, ...appuiApres('invité', delai)]).toEqual([delai, ['late'], false]);
      expect([delai, ...appuiApres('hôte', delai)]).toEqual([delai, ['gone'], false]);
    }
  });

  it('à 0,4 s, la porte montrée répond', () => {
    expect(appuiApres('invité', 0.4)).toEqual([[], true]);
    expect(appuiApres('hôte', 0.4)).toEqual([[], true]);
  });
});
