// AK01: l'ouverture d'une fête manquée, sa scène du soir ne se jouera pas. Aucun habitant ne la promet
// plus, ni ne parle de ce que les joueurs y auraient fait; vue, ils en parlent toujours.
import { describe, expect, it } from 'vitest';
import type { DialogueDef } from '../src/donnees/schemas/dialogue';
import type { Sim } from '../src/simulation/noyau/pas';
import { eventDayKey } from '../src/simulation/monde/calendrier';
import { closingOf, openingOf } from '../src/simulation/quetes/retour';
import { evaluateAll } from '../src/simulation/regles/conditions';
import { remember } from '../src/simulation/regles/memoire';
import { contextOf } from './aides-l3';
import { AUBRUNE, aubruneContent, quietAubrune, stationOnly } from './aides-scenes';

const content = stationOnly(aubruneContent());
const place = content.places[AUBRUNE];
if (place === undefined) throw new Error('Aubrune');

/**
 * Par fête: son jour, une heure où l'ouverture ne se lance plus, une autre où elle le peut encore, et les
 * mots de la scène du soir ou du rôle que l'ouverture donne aux joueurs.
 */
const FEASTS = [
  ['fete-des-barrieres-fleuries', 13, 1100, 700, /lisse|manivelle|barrière|relèv/i],
  ['nuit-des-lumignons', 27, 1290, 700, /flamme|lumignon|barrière|vôtre|lisse/i],
  ['concours-de-la-soupe', 41, 1100, 700, /jury|juge|louche|verdict|palmarès|goûté/i],
  ['veillee-du-premier-train', 55, 1200, 700, /lanterne|cloche|registre|craie|premier rôle/i],
] as const;
const TO_PLAYERS = /ta moitié|\bvous\b|votre|vôtre|\btoi\b/i;

/** Lignes qui disent un de ces mots aux joueurs sans rien supposer de l'ouverture: chacune, pourquoi. */
const HARMLESS: Readonly<Record<string, string>> = {
  'anatole-fete-barrieres#l2': 'la barrière est fleurie par le bourg, ils la gardent',
  'barnabe-fete-barrieres#l2': 'une chanson, à chanter quand on veut',
  'marthe-fete-barrieres#l1': 'elle dit justement que leurs fleurs manquent',
  'rosalie-fete-barrieres#l2': 'la route fermée, pas la scène du soir',
  'odette-fete-barrieres#l2': 'sa tourte',
  'martial-fete-soupe#l2': 'servi à table, comme tout le bourg',
  'anatole-fete-soupe#l2': 'la gamelle du quai',
  'honorine-fete-lumignons#l2': 'avant la nuit seulement (la nuit a sa réplique)',
};

const feastLines = place.dialogues.filter((d) => d.id.includes('-fete-'));

/** La ligne que dit ce dialogue à ce tour, par ses vraies conditions; `null`: il ne se lance pas. */
function said(sim: Sim, def: DialogueDef, turn: number): { id: string; text: string } | null {
  const ctx = { world: sim.world, content, actor: 0 } as const;
  remember(contextOf(sim), `aubrune.tour-fete.${def.villager}`, turn, 'duo');
  if (!evaluateAll(ctx, def.when)) return null;
  let id: string | null = def.start;
  for (let hops = 0; hops < 12 && id !== null; hops++) {
    const node: DialogueDef['nodes'][string] | undefined = def.nodes[id];
    if (node === undefined) throw new Error(`${def.id}#${id}`);
    if (node.kind === 'line') return { id: `${def.id}#${id}`, text: node.text };
    if (node.kind === 'effects') id = node.next;
    else if (node.kind === 'branch')
      id = node.cases.find((c) => evaluateAll(ctx, c.when))?.next ?? node.otherwise;
    else throw new Error(`${def.id}#${id}: ${node.kind}`);
  }
  throw new Error(`${def.id}: aucune ligne`);
}

function feastDay(
  feast: string,
  day: number,
  minutes: number,
  seen: boolean,
  closingMissed = false,
): Sim {
  const sim = quietAubrune(content, minutes, day, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
  sim.world.minutes = minutes;
  remember(contextOf(sim), eventDayKey(AUBRUNE, feast), day, 'duo');
  const event = content.time.events[AUBRUNE]?.find((e) => e.id === feast);
  const opening = event === undefined ? null : openingOf(content, AUBRUNE, event);
  if (opening === null) throw new Error(feast);
  if (seen) remember(contextOf(sim), `scenes.${AUBRUNE}.${opening.id}`, day, 'duo');
  // À 5 h, la clôture a eu lieu: jouée, elle aussi (GU06, l'essai du dessous la dit manquée).
  const closing = closingOf(content, AUBRUNE, opening);
  if (seen && minutes < 360 && closing !== null && !closingMissed)
    remember(contextOf(sim), `scenes.${AUBRUNE}.${closing.id}`, day, 'duo');
  return sim;
}

/** Tout ce que le bourg peut dire de cette fête à cette heure, et à l'heure d'Anatole (5 h). */
function heard(
  feast: string,
  day: number,
  hour: number,
  seen: boolean,
): { id: string; text: string }[] {
  const out = new Map<string, string>();
  for (const minutes of hour < 1000 ? [hour] : [hour, 310]) {
    const sim = feastDay(feast, day, minutes, seen);
    for (const def of feastLines)
      for (const turn of [0, 1, 2]) {
        const line = said(sim, def, turn);
        if (line !== null) out.set(line.id, line.text);
      }
  }
  return [...out].map(([id, text]) => ({ id, text }));
}

describe.each(FEASTS)('%s', (feast, day, late, early, role) => {
  it('ouverture manquée: personne ne promet la scène du soir, ni ne prête un rôle aux joueurs', () => {
    const lines = heard(feast, day, late, false);
    expect(lines.length, 'tout le bourg parle').toBeGreaterThan(20);
    const wrong = lines.filter(
      ({ id, text }) =>
        !id.endsWith('-manquee') && !(id in HARMLESS) && role.test(text) && TO_PLAYERS.test(text),
    );
    expect(wrong).toEqual([]);
    const missed = lines.filter(({ id }) => id.endsWith('-manquee'));
    expect(missed.length, 'quelqu’un le dit').toBeGreaterThan(0);
  });

  it('ouverture vue, ou encore possible: les répliques d’avant, aucune de rendez-vous manqué', () => {
    for (const lines of [heard(feast, day, late, true), heard(feast, day, early, false)])
      expect(lines.filter(({ id }) => id.endsWith('-manquee'))).toEqual([]);
  });
});

it('chaque réplique de rendez-vous manqué se dit, et chaque exception sert', () => {
  const all = FEASTS.flatMap(([feast, day, late]) => heard(feast, day, late, false));
  const ids = new Set(all.map((l) => l.id));
  const written = feastLines.flatMap((d) =>
    Object.keys(d.nodes)
      .filter((n) => n.endsWith('-manquee'))
      .map((n) => `${d.id}#${n}`),
  );
  expect(written.filter((id) => !ids.has(id))).toEqual([]);
  expect(written.length).toBeGreaterThan(20);
  const known = new Set(feastLines.flatMap((d) => Object.keys(d.nodes).map((n) => `${d.id}#${n}`)));
  expect(Object.keys(HARMLESS).filter((id) => !known.has(id))).toEqual([]);
});

it('ouverture vue, clôture manquée: Anatole ne félicite pas pour un lumignon jamais posé (GU06)', () => {
  const def = feastLines.find((d) => d.id === 'anatole-fete-lumignons');
  if (def === undefined) throw new Error('Anatole');
  const line = (missed: boolean) =>
    said(feastDay('nuit-des-lumignons', 27, 310, true, missed), def, 1)?.id;
  expect(line(true)).toBe('anatole-fete-lumignons#l2-manquee');
  expect(line(false)).toBe('anatole-fete-lumignons#l2');
});
