// L'appui dit tout ce que l'écran montrait: la cible et son mot, ou qu'il ne montrait rien (KF01, KG06).
import { describe, expect, it } from 'vitest';
import { createShownTarget } from '../src/entrees/cible-montree';
import { createControls } from '../src/entrees/commandes';
import type { GameView } from '../src/session';
import { offerKey } from '../src/simulation/briques/types';
import { aimOf } from '../src/simulation/briques/visee';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { IntentSchema, type Intent } from '../src/simulation/noyau/entrees';
import type { Sim } from '../src/simulation/noyau/pas';
import { newSim } from './aides';
import { contentWith } from './aides-l3';
import { put, run } from './aides-noyau';
import * as v from 'valibot';

const CONTENT = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
const porte = CONTENT.places.aubrune?.map.doors?.['maison-rdc-porte'] ?? { x: 0, y: 0 };

function poste(): { sim: Sim; appuie: (avant?: () => void) => Intent[] } {
  const sim = newSim(CONTENT);
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
  put(sim, 0, porte.x - 0.4, porte.y, 0);
  put(sim, 1, porte.x - 30, porte.y, 0);
  const partis: Intent[] = [];
  let presse = false;
  const view = {
    content: CONTENT,
    world: () => sim.world,
    localIndex: () => 0,
    aim: (who: 0 | 1) => aimOf(sim, who),
    send: (intent: Intent) => partis.push(intent),
  } as unknown as GameView;
  const controls = createControls({
    input: {
      isDown: () => false,
      wasPressed: (action: string) => action === 'act' && presse,
      pointer: { right: false, movementX: 0, wheel: 0 },
    } as never,
    view,
    now: () => 0,
    shownTarget: createShownTarget(view),
  });
  return {
    sim,
    appuie(avant) {
      run(sim, 1 / SIM_HZ);
      avant?.();
      controls.step();
      presse = true;
      controls.step();
      presse = false;
      return partis.splice(0).map((intent) => v.parse(IntentSchema, intent));
    },
  };
}

describe('ce que dit l’appui', () => {
  it('une bulle: sa cible et son mot, tels que l’hôte les lit', () => {
    const { sim, appuie } = poste();
    const aim = aimOf(sim, 0);
    if (aim === null) throw new Error('aucune bulle');
    expect(appuie()).toMatchObject([{ type: 'act', target: aim.id, verb: offerKey(aim) }]);
  });

  it('aucune bulle: rien n’est nommé, et cela se dit', () => {
    const { sim, appuie } = poste();
    sim.world.players[0].body.facing = Math.PI;
    expect(aimOf(sim, 0)).toBeNull();
    const [act] = appuie();
    expect(act).toMatchObject({ type: 'act', target: null });
    expect(act).not.toHaveProperty('verb');
  });

  it('la pile qui vient de disparaître: elle, sans le mot de ce qui la remplace', () => {
    const { sim, appuie } = poste();
    const sol = sim.world.places.aubrune?.ground;
    sol?.push({ id: 901, stack: { item: 'bois', count: 1 }, x: porte.x - 0.1, y: porte.y });
    expect(appuie()).toMatchObject([{ target: 'sol-901', verb: 'Ramasser' }]);
    sol?.splice(0);
    const [act] = appuie();
    expect(act).toMatchObject({ target: 'sol-901' });
    expect(act).not.toHaveProperty('verb');
  });

  it('pendant son propre geste, l’écran ne nomme rien: l’hôte juge', () => {
    const { sim, appuie } = poste();
    sim.world.players[0].body.facing = Math.PI;
    const [act] = appuie(() => {
      sim.world.players[0].gesture = { clip: 'pickup', target: null } as never;
    });
    expect(act).not.toHaveProperty('target');
  });
});
