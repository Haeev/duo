// Midi pile: la touche d'action juste après un geste de cuisine. L'appui qui finit le geste ne fait
// rien d'autre; un appui neuf, donné pendant le verrou, se joue une fois à sa fin, chez les deux.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { createShownTarget } from '../src/entrees/cible-montree';
import { createControls } from '../src/entrees/commandes';
import { INPUT_TUNING } from '../src/entrees/reglages';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import type { GameView } from '../src/session';
import { aimOf } from '../src/simulation/briques/visee';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import type { Sim } from '../src/simulation/noyau/pas';
import { serviceOf } from '../src/simulation/service/lecture';
import { MEMBERS } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { brasserieAt, takeAprons } from './aides-midi';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { standAt } from './aides-service';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

/** Pas du verrou de l'action après la fermeture d'un écran. */
const VERROU = Math.ceil((INPUT_TUNING.actReleaseGuardMs * SIM_HZ) / 1000);

interface Banc {
  readonly sim: Sim;
  /** Un pas; `touche`: appui neuf à ce pas, touche tenue. */
  pas(touche?: { neuf?: boolean; tenue?: boolean }): void;
  /** Appuis partis de cette machine. */
  readonly appuis: Extract<Intent, { type: 'act' }>[];
  /** Appuis perdus dits à l'écran. */
  readonly perdus: () => number;
  /** Un écran ordinaire, ouvert par-dessus. */
  ecran(ouvert: boolean): void;
  oublie(): void;
  /** L'image au noir. */
  noir(oui: boolean): void;
  /** Le service ferme: plus de poste, plus de geste. */
  ferme(): void;
  /** La bulle garde sa cible et propose autre chose. */
  change(mot: string): void;
  /** L'image se fige: le temps passe, aucun pas ne se joue. */
  fige(ms: number): void;
  /** Le geste est-il en cours chez l'hôte ? */
  geste(): boolean;
}

/** `moi` garnit au plan de travail; le geste vient de finir et l'écran de rendre la main. */
function banc(moi: 0 | 1, fin: 'geste' | 'fermeture' = 'geste'): Banc {
  const sim = brasserieAt(content, 720, { seed: 7 });
  takeAprons(sim, moi === 0 ? 1 : 0);
  const planche = serviceOf(sim)?.def.room.prep[0];
  if (planche === undefined) throw new Error('planche absente');
  standAt(sim, moi, planche);
  let now = 0;
  const link = createVirtualLink({ latencyMs: 40, jitterMs: 0, lossPercent: 0 }, 5, () => now);
  const host = createHost(sim, link.host, memoryLog(), 0);
  const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
  host.sendAll();
  const appuis: Banc['appuis'] = [];
  const envoie = (intent: Intent): void => {
    if (moi === 0) host.queueLocal(intent);
    else guest.queueIntent(intent);
  };
  const monde = (): ReturnType<GameView['world']> => (moi === 0 ? sim.world : guest.world());
  const view = {
    content,
    world: monde,
    localIndex: () => moi,
    aim: (who: 0 | 1) => {
      const world = monde();
      const vu = world === null ? null : aimOf({ content, world }, who);
      return vu === null || mot === null ? vu : { ...vu, verb: mot, key: mot };
    },
    send: (intent: Intent) => {
      if (intent.type === 'act') appuis.push(intent);
      envoie(intent);
    },
  } as unknown as GameView;
  let mot: string | null = null;
  let neuf = false;
  let tenue = false;
  let ecran = false;
  let noir = false;
  // L'écran suit l'état à l'image d'après: le geste ouvert ou fermé se voit un pas plus tard.
  let jeu = false;
  let perdus = 0;
  const controls = createControls({
    onLost: () => {
      perdus += 1;
    },
    input: {
      isDown: (action: string) => action === 'act' && tenue,
      wasPressed: (action: string) => action === 'act' && neuf,
      pointer: { right: false, movementX: 0, wheel: 0 },
    } as never,
    view,
    captured: () => jeu || ecran,
    veiled: () => noir,
    lit: () => !noir,
    now: () => now,
    shownTarget: createShownTarget(view),
  });
  const enGeste = (): boolean => {
    const world = monde();
    if (world === null) return false;
    return serviceOf({ content, world })?.state.work[moi]?.kind === 'gesture';
  };
  let seq = 0;
  const b: Banc = {
    sim,
    pas(touche = {}) {
      now += 1000 / SIM_HZ;
      link.deliver(now);
      neuf = touche.neuf ?? false;
      tenue = touche.tenue ?? false;
      const input = controls.step();
      host.step(moi === 0 ? input : idleInput(seq));
      guest.step(moi === 1 ? input : idleInput(seq));
      seq += 1;
      jeu = enGeste();
    },
    appuis,
    perdus: () => perdus,
    ecran(ouvert) {
      ecran = ouvert;
    },
    oublie: controls.forget,
    noir(oui) {
      noir = oui;
    },
    ferme() {
      const place = sim.world.places[HAUTEFONTE];
      if (place !== undefined) Reflect.deleteProperty(place, 'service');
      sim.revisions.place += 1;
    },
    change(nouveau) {
      mot = nouveau;
    },
    fige(ms) {
      now += ms;
    },
    geste: () => serviceOf(sim)?.state.work[moi]?.kind === 'gesture',
  };
  for (let i = 0; i < SIM_HZ / 2; i++) b.pas();
  b.pas({ neuf: true });
  for (let i = 0; i < 6 * SIM_HZ; i++) b.pas();
  expect(b.geste()).toBe(true);
  expect(appuis).toHaveLength(1);
  appuis.length = 0;
  // Le dernier coup de couteau finit le geste: c'est aussi la touche d'action.
  if (fin === 'fermeture') b.ferme();
  else envoie({ type: 'service_gesture', grade: 3 });
  b.pas({ neuf: true, tenue: true });
  for (let i = 0; i < SIM_HZ && enGeste(); i++) b.pas({ tenue: true });
  expect(b.geste()).toBe(false);
  // Le pas où l'écran vient de rendre la touche.
  b.pas({ tenue: true });
  return b;
}
const attend = (b: Banc, pas: number): void => {
  for (let i = 0; i < pas; i++) b.pas();
};

describe.each([
  ['l’hôte', 0],
  ['l’invité', 1],
] as const)('après un geste de service, %s', (_nom, moi) => {
  it('l’appui qui a fini le geste ne fait rien d’autre', () => {
    const b = banc(moi);
    attend(b, 3 * VERROU);
    expect(b.appuis).toEqual([]);
    expect(b.geste()).toBe(false);
  });

  it('un appui neuf pendant le verrou se joue à sa fin, une seule fois, et agit', () => {
    const b = banc(moi);
    b.pas();
    b.pas({ neuf: true });
    b.pas({ neuf: true });
    expect(b.appuis).toEqual([]);
    attend(b, 3 * VERROU);
    expect(b.appuis).toHaveLength(1);
    expect(b.geste()).toBe(true);
  });

  it('la touche encore tenue à la fin du verrou ne le retarde pas', () => {
    const b = banc(moi);
    b.pas();
    b.pas({ neuf: true, tenue: true });
    for (let i = 0; i < 2 * VERROU; i++) b.pas({ tenue: true });
    expect(b.appuis).toHaveLength(1);
  });

  it('KI04: il ne se joue que si la bulle est restée la même', () => {
    const memes = banc(moi);
    memes.pas({ neuf: true });
    const vue = aimOf(memes.sim, moi)?.id;
    attend(memes, 3 * VERROU);
    expect(memes.appuis.map((a) => a.target)).toEqual([vue]);
    const autre = banc(moi);
    autre.pas({ neuf: true });
    autre.sim.world.players[moi].body.facing += Math.PI;
    attend(autre, 3 * VERROU);
    expect(aimOf(autre.sim, moi)?.id).not.toBe(vue);
    expect(autre.appuis).toEqual([]);
  });

  it('KI04: même cible, mais le mot de la bulle a changé: il s’oublie', () => {
    const b = banc(moi);
    b.pas({ neuf: true });
    const vue = aimOf(b.sim, moi);
    b.change('Essuyer');
    attend(b, 3 * VERROU);
    expect(aimOf(b.sim, moi)?.id).toBe(vue?.id);
    expect(b.appuis).toEqual([]);
    // Un appui neuf part, avec le mot que l'écran montre maintenant.
    b.pas({ neuf: true });
    expect(b.appuis).toMatchObject([{ target: vue?.id }]);
    expect(b.appuis[0]?.verb).toMatch(/Essuyer/);
  });

  it('un appui perdu parce que la bulle a changé se voit, une fois; un appui joué ou annulé, non', () => {
    const change = banc(moi);
    change.pas({ neuf: true });
    change.change('Essuyer');
    attend(change, 3 * VERROU);
    expect([change.appuis.length, change.perdus()]).toEqual([0, 1]);
    const joue = banc(moi);
    joue.pas({ neuf: true });
    attend(joue, 3 * VERROU);
    expect([joue.appuis.length, joue.perdus()]).toEqual([1, 0]);
    const annule = banc(moi);
    annule.pas({ neuf: true });
    annule.oublie();
    attend(annule, 3 * VERROU);
    const fige = banc(moi);
    fige.pas({ neuf: true });
    fige.fige(2000);
    attend(fige, 3 * VERROU);
    expect([annule.perdus(), fige.perdus()]).toEqual([0, 0]);
  });

  it('KI03: le service ferme en plein geste, ou pendant le verrou: rien ne part', () => {
    const plein = banc(moi, 'fermeture');
    plein.pas({ neuf: true });
    attend(plein, 3 * VERROU);
    const pendant = banc(moi);
    pendant.pas({ neuf: true });
    pendant.ferme();
    attend(pendant, 3 * VERROU);
    expect([plein.appuis, pendant.appuis]).toEqual([[], []]);
  });

  it('le noir, ou une autre phase de la partie, l’oublient', () => {
    const noir = banc(moi);
    noir.pas({ neuf: true });
    noir.noir(true);
    attend(noir, 2);
    noir.noir(false);
    attend(noir, 3 * VERROU);
    const phase = banc(moi);
    phase.pas({ neuf: true });
    phase.sim.world.common.phase = 'boarding';
    phase.sim.revisions.common += 1;
    attend(phase, 3 * VERROU);
    expect([noir.appuis, phase.appuis]).toEqual([[], []]);
  });

  it('un écran ouvert entre-temps le prend: rien ne part, même une fois refermé', () => {
    const b = banc(moi);
    b.pas({ neuf: true });
    b.ecran(true);
    attend(b, 3);
    b.ecran(false);
    attend(b, 3 * VERROU);
    expect(b.appuis).toEqual([]);
  });

  it('une pause l’oublie', () => {
    const b = banc(moi);
    b.pas({ neuf: true });
    b.oublie();
    attend(b, 3 * VERROU);
    expect(b.appuis).toEqual([]);
  });

  it('une image figée ne le joue pas longtemps après', () => {
    const b = banc(moi);
    b.pas({ neuf: true });
    b.fige(2000);
    attend(b, 3 * VERROU);
    expect(b.appuis).toEqual([]);
  });

  it('un écran ordinaire garde sa règle: l’appui tardif est avalé', () => {
    const b = banc(moi);
    attend(b, 3 * VERROU);
    b.ecran(true);
    attend(b, 3);
    b.ecran(false);
    attend(b, 2);
    b.pas({ neuf: true });
    attend(b, 3 * VERROU);
    expect(b.appuis).toEqual([]);
  });
});
