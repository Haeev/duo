// Ce que propose la bulle, famille par famille, lu par l'hôte et par l'invité à travers le réseau
// (KF01): les deux machines nomment la même chose, l'appui qui la nomme agit; si la proposition a
// changé entre-temps, rien ne se fait et la bulle clignote.
import { describe, expect, it } from 'vitest';
import { aimOf } from '../src/simulation/briques/visee';
import { offerKey } from '../src/simulation/briques/types';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { contextOf, wait } from './aides-l3';
import { duo } from './aides-bulle-a-deux';
import { put } from './aides-noyau';
import { lieDown } from './aides-prologue';
import { ACT_3, aubruneAt, aubruneContent, openStep } from './aides-suites-aubrune';

const content = aubruneContent();
const PLACE = content.places.aubrune;
if (PLACE === undefined) throw new Error('Aubrune absente');

/** Une partie à midi, chacun hors du chemin de l'autre, sans scène. */
function partie(steps: Parameters<typeof aubruneAt>[1] = {}): Sim {
  const sim = aubruneAt(content, steps);
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  sim.world.minutes = 720;
  return sim;
}
/** Met l'invité devant ce meuble: le premier côté d'où il le vise. */
function devant(sim: Sim, id: string): void {
  const o = PLACE?.map.objects.find((m) => m.id === id);
  if (o === undefined) throw new Error(`${id} absent`);
  for (const r of [0.8, 1.1, 1.4])
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      put(sim, 1, o.x + r * Math.cos(a), o.y + r * Math.sin(a), a + Math.PI);
      if (aimOf(sim, 1)?.id === id) return;
    }
  throw new Error(`${id}: jamais visé`);
}

const refus = (events: readonly GameEvent[]): string[] =>
  events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));

describe('une proposition, deux machines', () => {
  it('une porte: « Sortir » sort; « Entrer », qu’elle ne propose pas, clignote', () => {
    const sim = partie();
    const porte = PLACE.map.doors?.['maison-rdc-porte'] ?? { x: 0, y: 0 };
    put(sim, 1, porte.x - 0.4, porte.y, 0);
    const d = duo(content, sim, 12);
    const aim = d.bulle();
    expect(aim.verb).toBe('Sortir');
    expect(refus(d.appuie(aim, 'Entrer'))).toEqual(['late']);
    expect(sim.world.players[1].body.x).toBeCloseTo(porte.x - 0.4, 3);
    expect(refus(d.appuie(aim))).toEqual([]);
    expect(Math.abs(sim.world.players[1].body.y - porte.y)).toBeGreaterThan(3);
  });

  it('la draisine: l’appui parti pour la sortir ne la rentre pas', () => {
    const sim = partie();
    remember(contextOf(sim), 'aubrune.draisine.sortie', true, 'duo');
    put(sim, 1, 219.3, 92.5, 0);
    const sortie = (): boolean => sim.world.places.aubrune?.vehicles?.draisine?.out === true;
    const d = duo(content, sim, 12);
    const sortir = d.bulle();
    expect(sortir.verb).toBe('Sortir la draisine');
    expect(refus(d.appuie(sortir))).toEqual([]);
    expect(sortie()).toBe(true);
    const rentrer = d.bulle();
    expect([rentrer.id, rentrer.verb]).toEqual([sortir.id, 'Rentrer la draisine']);
    expect(refus(d.appuie(rentrer, sortir.verb))).toEqual(['late']);
    expect(sortie()).toBe(true);
    d.appuie(rentrer);
    expect(sortie()).toBe(false);
  });

  it('un étal: ce qu’il propose suit son marchand, et l’appui aussi', () => {
    const sim = partie();
    devant(sim, 'forge-haches');
    const d = duo(content, sim, 12);
    const aim = d.bulle();
    const autre = aim.verb === 'Parler' ? 'Acheter' : 'Parler';
    expect(refus(d.appuie(aim, autre))).toEqual(['late']);
    const events = d.appuie(aim);
    expect(refus(events)).toEqual(aim.refusal === null ? [] : [aim.refusal]);
    expect(events.length).toBeGreaterThan(0);
  });

  it('un lit: l’appui qui couche, donné deux fois, ne met pas le réveil', () => {
    const etapes = PLACE.quests[ACT_3]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
    const sim = partie({ [ACT_3]: etapes.slice(0, etapes.indexOf('depart')) });
    openStep(sim, 'aubrune.acte3.depart');
    sim.world.minutes = 21 * 60;
    devant(sim, 'lit-pension-2');
    const coucher = aimOf(sim, 1);
    lieDown(sim, 1, 'lit-pension-2');
    wait(sim, 0.5);
    const d = duo(content, sim, 12);
    const reveil = d.bulle();
    expect([reveil.id, reveil.action]).toEqual([coucher?.id, 'alarm']);
    if (coucher === null) throw new Error('lit jamais visé');
    expect(refus(d.appuie(reveil, offerKey(coucher)))).toEqual(['late']);
    const mis = d.appuie(reveil);
    expect(mis).toContainEqual(expect.objectContaining({ type: 'alarm_set', answer: 'set' }));
  });

  it('un habitant: « Parler » ouvre la conversation, un autre mot non', () => {
    const sim = partie();
    const achille = sim.world.places.aubrune?.villagers.achille;
    if (achille === undefined) throw new Error('Achille absent');
    const { x, y } = achille.body;
    put(sim, 1, x - 0.8, y, 0);
    const d = duo(content, sim, 12);
    const aim = d.bulle();
    expect([aim.kind, aim.verb]).toEqual(['villager', 'Parler']);
    expect(refus(d.appuie(aim, 'Acheter'))).toEqual(['late']);
    expect(sim.world.players[1].talk).toBeNull();
    d.appuie(aim);
    expect(sim.world.players[1].talk).not.toBeNull();
  });
});
