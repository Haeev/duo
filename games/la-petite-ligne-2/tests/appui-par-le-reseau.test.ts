// L'appui nommé à travers le vrai canal de l'invité: un mot trop long, une cible nulle, une cible
// d'ailleurs. Rien de cela ne doit perdre le message, donc les commandes du pas qu'il porte.
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { CHANNEL, GuestInputSchema } from '../src/reseau/canaux';
import { createHost } from '../src/reseau/hote';
import { offerKey } from '../src/simulation/briques/types';
import { aimOf } from '../src/simulation/briques/visee';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import { put } from './aides-noyau';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { aubruneAt, aubruneContent } from './aides-suites-aubrune';

const content = aubruneContent();

/** L'invité devant la porte de la maison, un pas vers le nord dans le même message que son appui. */
function envoie(appui: { target?: string | null; verb?: string }): {
  refus: string[];
  marche: boolean;
  dehors: boolean;
} {
  const sim = aubruneAt(content, {});
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  const porte = content.places.aubrune?.map.doors?.['maison-rdc-porte'] ?? { x: 0, y: 0 };
  put(sim, 1, porte.x - 0.4, porte.y, 0);
  let now = 0;
  const link = createVirtualLink({ latencyMs: 20, jitterMs: 0, lossPercent: 0 }, 5, () => now);
  const host = createHost(sim, link.host, memoryLog(), 0);
  const canal = link.guest.channel(CHANNEL.guestInput, {
    mode: 'reliable',
    schema: GuestInputSchema,
  });
  canal.send({
    inputs: [{ ...idleInput(1), moveY: -1 }],
    intents: [{ type: 'act', tick: 0, ...appui }],
  });
  const refus: string[] = [];
  const { y } = sim.world.players[1].body;
  for (let i = 0; i < 5; i++) {
    now += 1000 / SIM_HZ;
    link.deliver(now);
    for (const e of host.step(idleInput(i)))
      if (e.type === 'refused' && e.player === 1) refus.push(e.reason);
  }
  const { body } = sim.world.players[1];
  return { refus, marche: body.y < y, dehors: Math.abs(body.y - y) > 3 };
}
const PORTE = 's-maison-rdc-porte';

describe('un appui reçu par l’hôte', () => {
  it('nommé juste: il agit', () => {
    expect(envoie({ target: PORTE, verb: 'Sortir' })).toMatchObject({ refus: [], dehors: true });
  });

  it('mot de plus de 40 signes: refusé, et les commandes du pas passent quand même', () => {
    expect(envoie({ target: PORTE, verb: 'Sortir'.padEnd(300, '!') })).toEqual({
      refus: ['late'],
      marche: true,
      dehors: false,
    });
  });

  it('cible nulle: rien ne se fait, le pas se joue', () => {
    expect(envoie({ target: null })).toEqual({ refus: [], marche: true, dehors: false });
  });

  it('cible d’un autre lieu: « Plus là », le pas se joue', () => {
    expect(envoie({ target: 'poteau-du-quai' })).toEqual({
      refus: ['gone'],
      marche: true,
      dehors: false,
    });
  });
});

describe('le mot envoyé', () => {
  it('tient toujours dans le message, même si une fiche écrit un verbe interminable', () => {
    const verb = 'Remonter la grande horloge de la tour jusqu’au dernier cran';
    expect(verb.length).toBeGreaterThan(40);
    const intent = { type: 'act', target: 'horloge', verb: offerKey({ verb }) };
    const lu = v.safeParse(GuestInputSchema, { inputs: [idleInput(1)], intents: [intent] });
    expect(lu.success && lu.output.intents).toEqual([intent]);
  });

  it('le poteau d’essai n’est pas à Aubrune (l’essai d’avant parle bien d’ailleurs)', () => {
    const sim = aubruneAt(content, {});
    expect(aimOf(sim, 1, undefined, 'poteau-du-quai')).toBeNull();
    expect(content.places['essai-gare']?.map.objects.some((o) => o.id === 'poteau-du-quai')).toBe(
      true,
    );
  });
});
