// Les quartiers où l'on ne descend pas encore: la raison dite partout est la même, elle ne promet aucun
// papier, et tout ce qui la dit s'en va le jour où un quartier ouvre.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const HERE = '../donnees-src/lieux/hautefonte/';
const read = (file: string): unknown =>
  JSON.parse(readFileSync(new URL(HERE + file, import.meta.url), 'utf8'));
interface Stop {
  readonly name: string;
  readonly platform: unknown;
  readonly closed?: string | null;
}
const STOPS = ['gare', 'port', 'arcades', 'hauteurs'].map(
  (id) => read(`tramway/${id}.json`) as Stop,
);

/** Toutes les phrases d'une fiche, où qu'elles soient. */
function texts(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (typeof node !== 'object' || node === null) return [];
  return Object.values(node).flatMap(texts);
}
const said = texts(read('dialogues/jo-accueil.json')).filter((t) => t.includes('riverains'));
const objective = texts(read('quetes/le-bureau-512.json')).filter((t) => t.includes('riverains'));

describe('les quartiers fermés', () => {
  it('« Riverains seulement »: jamais un visa ni un badge, que le joueur ne peut pas encore avoir', () => {
    const closed = STOPS.filter((stop) => (stop.closed ?? null) !== null);
    expect(closed.length).toBeGreaterThan(0);
    for (const { name, closed: text } of closed) {
      expect(text).toContain(`${name}. Riverains seulement, jusqu'à nouvel ordre.`);
      expect(text).not.toMatch(/visa|badge/i);
    }
    for (const text of said) expect(text).not.toMatch(/visa|badge/i);
  });

  it('Jo nomme exactement les quartiers fermés, et l’objectif ne les dit que s’il en reste', () => {
    const closed = STOPS.filter((stop) => (stop.closed ?? null) !== null).map((stop) => stop.name);
    const open = STOPS.map((stop) => stop.name).filter((name) => !closed.includes(name));
    // Un quai sans raison de fermer est ouvert: il a sa plate-forme.
    for (const stop of STOPS) expect(stop.platform !== null).toBe(open.includes(stop.name));
    if (closed.length === 0) {
      expect([...said, ...objective], 'plus rien n’est fermé: ces phrases mentent').toEqual([]);
      return;
    }
    expect(said).toHaveLength(1);
    for (const name of closed) expect(said[0]).toContain(name);
    for (const name of open) expect(said[0]).not.toContain(name);
    expect(objective).toHaveLength(closed.length > 0 ? 1 : 0);
  });
});
