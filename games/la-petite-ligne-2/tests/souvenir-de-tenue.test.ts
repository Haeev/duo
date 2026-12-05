// Souvenir de tenue (cahier 4.9, R41): les habitants remarquent ce que porte un joueur, une fois par
// tenue. Tout est donnée: conditions `wears_piece` et `wears_tag`, répliques `<habitant>-souvenir-tenue`.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { Condition } from '../src/donnees/schemas/regles';
import { startTalk } from '../src/simulation/dialogues/conversation';
import type { Sim } from '../src/simulation/noyau/pas';
import { evaluate } from '../src/simulation/regles/conditions';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { newSim } from './aides';
import { visit } from './aides-visite';

type Json = Record<string, unknown>;

const AUBRUNE = 'aubrune';
const FAKE_ID = 'odette-essai-tenue';
const FAKE_TEXT = 'Phrase factice de tenue pour le test.';

const content: Content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Json };
  settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
  // Gabarit rempli sans code: un fichier de données, priorité au-dessus des autres souvenirs.
  files[`lieux/aubrune/dialogues/${FAKE_ID}.json`] = {
    schema: 1,
    id: FAKE_ID,
    villager: 'odette',
    priority: 40,
    when: [{ type: 'wears_piece', pieces: ['hat-cap'] }],
    once: 'player',
    start: 'souvenir',
    nodes: {
      souvenir: { kind: 'line', speaker: 'odette', text: FAKE_TEXT, emote: null, next: null },
    },
  };
});

function dress(sim: Sim, player: PlayerIndex, pieceId: string | null): void {
  const piece = pieceId === null ? undefined : content.pieces[pieceId];
  if (pieceId !== null && piece === undefined) throw new Error(`pièce inconnue ${pieceId}`);
  sim.world.players[player].look = {
    shape: 'adult-f-medium',
    skin: 0,
    pieces: piece === undefined ? [] : [{ slot: piece.slot, id: piece.id, colors: [] }],
  };
}

function freshSim(): Sim {
  const sim = newSim(content);
  wait(sim, 0.5);
  if (sim.world.common.story) sim.world.common.story.scene = null;
  return sim;
}

/** Une conversation entière avec l'habitant; rend les dialogues entendus. */
function talk(sim: Sim, player: PlayerIndex, villager: string): string[] {
  visit(sim, player, villager);
  expect(startTalk(contextOf(sim), player, villager), `parler à ${villager}`).toBe(true);
  const heard: string[] = [];
  for (let i = 0; i < 12; i++) {
    const state = sim.world.players[player].talk;
    if (state === null) break;
    if (!heard.includes(state.dialogue)) heard.push(state.dialogue);
    wait(sim, 0.25);
    act(sim, player, { type: 'talk_next' });
  }
  if (sim.world.players[player].talk !== null) act(sim, player, { type: 'talk_close' });
  wait(sim, 0.3);
  return heard;
}

describe('souvenir de tenue', () => {
  it('la condition lit la tenue portée: pièce, catégorie, et personne sans tenue', () => {
    const sim = freshSim();
    const ctx = (actor: PlayerIndex | null): Parameters<typeof evaluate>[0] => ({
      world: sim.world,
      content,
      actor,
    });
    const cap: Condition = { type: 'wears_piece', pieces: ['hat-cap', 'hat-straw'] };
    const shop: Condition = { type: 'wears_tag', tag: 'mercerie' };
    dress(sim, 0, 'hat-cap');
    dress(sim, 1, null);
    expect(evaluate(ctx(0), cap)).toBe(true);
    expect(evaluate(ctx(1), cap)).toBe(false);
    expect(evaluate(ctx(null), cap)).toBe(true);
    // La casquette porte l'étiquette `mercerie` dans le catalogue; une tenue de départ ne l'a pas.
    expect(evaluate(ctx(0), shop)).toBe(true);
    dress(sim, 0, 'top-tee');
    expect(evaluate(ctx(0), shop)).toBe(false);
    sim.world.players[0].look = null;
    expect(evaluate(ctx(0), cap)).toBe(false);
  });

  it('Solange reconnaît une pièce de sa mercerie, une seule fois', () => {
    const sim = freshSim();
    sim.world.players[0].needs.hygiene = 100;
    dress(sim, 0, 'top-cardigan');
    const first = talk(sim, 0, 'solange');
    expect(first).toContain('solange-souvenir-tenue');
    for (let i = 0; i < 4; i++)
      expect(talk(sim, 0, 'solange'), 'pas deux fois').not.toContain('solange-souvenir-tenue');
  });

  it("celui qui ne porte pas la pièce ne l'entend pas, et chacun a sa propre fois", () => {
    const sim = freshSim();
    for (const p of [0, 1] as const) sim.world.players[p].needs.hygiene = 100;
    dress(sim, 0, 'top-cardigan');
    dress(sim, 1, 'top-tee');
    expect(talk(sim, 1, 'solange')).not.toContain('solange-souvenir-tenue');
    expect(talk(sim, 0, 'solange')).toContain('solange-souvenir-tenue');
    // Le second joueur met la pièce à son tour: il l'entend, lui aussi une fois.
    dress(sim, 1, 'top-cardigan');
    expect(talk(sim, 1, 'solange')).toContain('solange-souvenir-tenue');
    expect(talk(sim, 1, 'solange')).not.toContain('solange-souvenir-tenue');
  });

  it('un exemplaire factice ajouté par les seules données fonctionne', () => {
    const sim = freshSim();
    sim.world.players[0].needs.hygiene = 100;
    expect(content.places[AUBRUNE]?.dialogues.some((d) => d.id === FAKE_ID)).toBe(true);
    dress(sim, 0, 'shoes-pebble');
    expect(talk(sim, 0, 'odette')).not.toContain(FAKE_ID);
    dress(sim, 0, 'hat-cap');
    expect(talk(sim, 0, 'odette')).toContain(FAKE_ID);
    expect(talk(sim, 0, 'odette')).not.toContain(FAKE_ID);
  });

  it('chaque habitant écrit a sa réplique de tenue, sans tiret long', () => {
    const own = (content.places[AUBRUNE]?.dialogues ?? []).filter((d) =>
      d.id.endsWith('-souvenir-tenue'),
    );
    expect(own.length).toBeGreaterThanOrEqual(6);
    for (const d of own) {
      expect(d.once, d.id).toBe('player');
      expect(d.when, d.id).toHaveLength(1);
      const line = d.nodes[d.start];
      if (line?.kind !== 'line') throw new Error(`${d.id}: une seule réplique attendue`);
      expect(line.text.length, d.id).toBeLessThanOrEqual(170);
      expect(line.text, d.id).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`));
    }
  });
});
