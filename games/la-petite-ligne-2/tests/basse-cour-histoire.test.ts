// Poules promises par l'histoire (audit C22, point 4): le cadeau d'Odette ne se perd ni par un
// renommage, ni par un achat, ni par un abri plein, et ne se redonne pas après un renommage.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { shelterView } from '../src/simulation/elevage/abri';
import { ANIMAL_NAME_MAX } from '../src/simulation/elevage/intentions';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { applyEffects } from '../src/simulation/regles/effets';
import { MEMBERS, newSim } from './aides';
import { contentWith, contextOf, wait } from './aides-l3';
import { send } from './aides-noyau';

type Json = Record<string, unknown>;
const COOP = 'poulailler-jardin';

function aubrune(edit: (files: Record<string, Json>) => void = () => undefined): Content {
  return contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: Json };
    settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
    edit(files);
  });
}
const content = aubrune();

function start(from: Content = content): Sim {
  const sim = newSim(from);
  wait(sim, 0.1);
  return sim;
}

/** « On les prend ! », dit à Odette par ce joueur. */
function gift(sim: Sim, player: PlayerIndex): void {
  const dialogue = sim.content.places.aubrune?.dialogues.find((d) => d.id === 'odette-poules');
  const choice = dialogue?.nodes.choix;
  if (choice?.kind !== 'choice') throw new Error('choix des poules absent');
  applyEffects(contextOf(sim), player, choice.options.find((o) => o.id === 'oui')?.effects ?? []);
}

const names = (sim: Sim): string[] | undefined =>
  shelterView(sim, COOP)?.animals.map((a) => a.name);

const rename = (sim: Sim, animal: number, name: string): Sim['events'] =>
  send(sim, 0, { type: 'animal_rename', target: COOP, animal, name });

describe('poules promises par l’histoire', () => {
  it('une poule achetée ne peut pas prendre « Capucine » avant le cadeau: il arrive entier', () => {
    const sim = start();
    send(sim, 0, { type: 'animal_buy', target: COOP });
    expect(rename(sim, 0, ' Capucine ')).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'name-promised' }),
    );
    gift(sim, 0);
    expect(names(sim)).toEqual(['Bichette', 'Pimprenelle', 'Capucine']);
  });

  it('une poule du cadeau renommée ne revient pas quand l’autre joueur dit oui à son tour', () => {
    const sim = start();
    gift(sim, 0);
    rename(sim, 0, 'Duchesse');
    gift(sim, 1);
    expect(names(sim)).toEqual(['Duchesse', 'Capucine']);
    // Le nom est alors libre pour une autre.
    rename(sim, 1, 'Pimprenelle');
    gift(sim, 1);
    expect(names(sim)).toEqual(['Duchesse', 'Pimprenelle']);
  });

  it('un nom déjà porté par une autre poule du poulailler est refusé, le sien ne l’est pas', () => {
    const sim = start();
    gift(sim, 0);
    expect(rename(sim, 0, 'Capucine')).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'name-taken' }),
    );
    expect(rename(sim, 0, 'Pimprenelle').filter((e) => e.type === 'refused')).toEqual([]);
    expect(names(sim)).toEqual(['Pimprenelle', 'Capucine']);
  });

  it('la mémoire du cadeau tient dans la sauvegarde', () => {
    const sim = start();
    gift(sim, 0);
    rename(sim, 0, 'Duchesse');
    const restored = restoreWorld(content, structuredClone(snapshotOf(sim.world)), MEMBERS);
    if (!('world' in restored)) throw new Error('sauvegarde refusée');
    const again = createSim(content, restored.world);
    gift(again, 1);
    expect(names(again)).toEqual(['Duchesse', 'Capucine']);
  });

  it('abri rempli d’achats avant le cadeau: les deux poules d’Odette arrivent quand même', () => {
    const sim = start();
    for (const player of [0, 0, 1, 1] as const)
      send(sim, player, { type: 'animal_buy', target: COOP });
    expect(names(sim)).toHaveLength(4);
    gift(sim, 0);
    expect(names(sim)?.slice(4)).toEqual(['Pimprenelle', 'Capucine']);
    sim.world.players[0].money = 5000;
    expect(send(sim, 0, { type: 'animal_buy', target: COOP })).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'shelter-full' }),
    );
    expect(sim.world.players[0].money).toBe(5000);
  });

  it('un achat saute un prénom promis, même proposé par la fiche de l’espèce', () => {
    const sim = start(
      aubrune((files) => {
        const hen = files['commun/especes/poule.json'];
        if (hen !== undefined) hen.names = ['Capucine', 'Bichette'];
      }),
    );
    send(sim, 0, { type: 'animal_buy', target: COOP });
    expect(names(sim)).toEqual(['Bichette']);
  });

  it('l’hôte nettoie et borne le nom reçu, et refuse un nom vide', () => {
    const sim = start();
    gift(sim, 0);
    rename(sim, 0, '  La \n  Reine\u200b ');
    expect(names(sim)?.[0]).toBe('La Reine');
    rename(sim, 0, 'x'.repeat(40));
    expect(names(sim)?.[0]).toHaveLength(ANIMAL_NAME_MAX);
    expect(rename(sim, 0, '   ')).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'name-empty' }),
    );
  });
});
