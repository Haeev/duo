// KF04 (KG03): une intention de l'invité se joue avec la commande de marche où elle est née, pas à
// son arrivée: les pas qui la précèdent dans la file sont faits avant elle.
import { describe, expect, it } from 'vitest';
import { CHANNEL, GuestInputSchema } from '../src/reseau/canaux';
import { createHost } from '../src/reseau/hote';
import { NET_SETTINGS } from '../src/reseau/reglages';
import { idleInput, type Intent, type StepInput } from '../src/simulation/noyau/entrees';
import { gameContent, newSim } from './aides';
import { createVirtualLink, memoryLog } from './aides-reseau';

const content = gameContent();
const APPUI: Intent = { type: 'act' };

/** Un hôte au pas factice: il note, à chaque pas, la commande de l'invité et ses intentions. */
function hote(): {
  envoie: (seq: number, marche: boolean, ...intents: Intent[]) => void;
  pas: (n?: number) => void;
  joue: { seq: number; intents: number }[];
  host: ReturnType<typeof createHost>;
} {
  let now = 0;
  const link = createVirtualLink({ latencyMs: 0, jitterMs: 0, lossPercent: 0 }, 1, () => now);
  const joue: { seq: number; intents: number }[] = [];
  const host = createHost(newSim(content), link.host, memoryLog(), 0, {
    advance: (sim, inputs, intents) => {
      sim.world.tick += 1;
      joue.push({ seq: inputs[1].seq, intents: intents.filter((i) => i.player === 1).length });
    },
  });
  const canal = link.guest.channel(CHANNEL.guestInput, {
    mode: 'reliable',
    schema: GuestInputSchema,
  });
  return {
    envoie(seq, marche, ...intents) {
      const frame: StepInput = { ...idleInput(seq), moveX: marche ? 1 : 0 };
      canal.send({ inputs: [frame], intents });
    },
    pas(n = 1) {
      for (let i = 0; i < n; i++) {
        now += 1000 / 30;
        link.deliver(now);
        host.step(idleInput(0));
      }
    },
    joue,
    host,
  };
}
const quand = (joue: readonly { seq: number; intents: number }[]): number[] =>
  joue.filter((j) => j.intents > 0).map((j) => j.seq);

describe('l’intention et sa commande', () => {
  it('une rafale de marche: l’appui se joue après les pas qui le précèdent', () => {
    const h = hote();
    for (let seq = 1; seq <= 6; seq++) h.envoie(seq, true, ...(seq === 5 ? [APPUI] : []));
    h.pas(8);
    expect(quand(h.joue)).toEqual([5]);
  });

  it('commande écartée ou déjà devinée: l’appui part au plus tard au pas suivant', () => {
    const h = hote();
    // Immobile, la file ne garde que les dernières: la commande de l'appui est écartée.
    const n = NET_SETTINGS.input.idleBuffered + 6;
    for (let seq = 1; seq <= n; seq++) h.envoie(seq, false, ...(seq === 2 ? [APPUI] : []));
    h.pas(1);
    expect(h.joue.map((j) => j.intents)).toEqual([1]);
    // En marche, un pas deviné compte pour le numéro suivant: arrivé après, l'appui n'attend pas.
    const g = hote();
    g.envoie(1, true);
    g.pas(2);
    g.envoie(2, true, APPUI);
    g.pas(1);
    expect(g.joue.map((j) => j.intents)).toEqual([0, 0, 1]);
  });

  it('reprise de la liaison: un appui en attente ne reste pas coincé', () => {
    const h = hote();
    for (let seq = 1; seq <= 4; seq++) h.envoie(seq, true, ...(seq === 4 ? [APPUI] : []));
    h.pas(1);
    h.host.resume();
    h.pas(1);
    expect(h.joue.map((j) => j.intents)).toEqual([0, 1]);
  });
});
