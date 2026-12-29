/** La bulle que lisent l'hôte et l'invité à travers un réseau de 40 ms, et l'appui de l'invité dessus. */
import { expect } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import { offerKey, type Aim } from '../src/simulation/briques/types';
import { aimOf } from '../src/simulation/briques/visee';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { MEMBERS } from './aides';
import { createVirtualLink, memoryLog } from './aides-reseau';

export interface Duo {
  /** La bulle de l'invité: celle de son écran, vérifiée contre celle de l'hôte. */
  bulle(): Aim;
  /** L'invité appuie, son écran proposant `verb`; ce que l'hôte en dit et en fait. */
  appuie(aim: Aim, verb?: string): GameEvent[];
}

/** `suite`: pas joués après l'appui, avant de rendre ce qui est arrivé à l'invité. */
export function duo(content: Content, sim: Sim, suite: number): Duo {
  let now = 0;
  const link = createVirtualLink({ latencyMs: 40, jitterMs: 0, lossPercent: 0 }, 5, () => now);
  const log = memoryLog();
  const host = createHost(sim, link.host, log, 0);
  const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
  host.sendAll();
  let seq = 0;
  const avance = (pas: number): GameEvent[] => {
    const events: GameEvent[] = [];
    for (let i = 0; i < pas; i++) {
      now += 1000 / SIM_HZ;
      link.deliver(now);
      events.push(...host.step(idleInput(seq)));
      guest.step(idleInput((seq += 1)));
    }
    return events.filter((e) => 'player' in e && e.player === 1);
  };
  return {
    bulle() {
      avance(SIM_HZ / 2);
      const world = guest.predicted();
      const ici = world === null ? null : aimOf({ content, world }, 1);
      const chezHote = aimOf(sim, 1);
      if (ici === null || chezHote === null) throw new Error('aucune bulle');
      expect([ici.id, offerKey(ici)]).toEqual([chezHote.id, offerKey(chezHote)]);
      expect(offerKey(ici).length).toBeLessThanOrEqual(40);
      return ici;
    },
    appuie(aim, verb = offerKey(aim)) {
      guest.queueIntent({ type: 'act', tick: guest.world()?.tick ?? 0, target: aim.id, verb });
      const events = avance(suite);
      expect(log.entries.filter((e) => e.level === 'error')).toEqual([]);
      return events;
    },
  };
}
