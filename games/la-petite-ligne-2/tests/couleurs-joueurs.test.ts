// HW09: la couleur suit le personnage, pas la place du soir.
import { describe, expect, it } from 'vitest';
import { characterColors } from '../src/rendu/couleurs-joueurs';

const mac = { id: 'mac', colorHex: '#111111' };
const pc = { id: 'pc', colorHex: '#222222' };

describe('couleurs des personnages', () => {
  it('rôles échangés: chacun garde la sienne', () => {
    const colors = characterColors(() => ['mac', 'pc'], pc, mac);
    expect([colors[0], colors[1]]).toEqual(['#111111', '#222222']);
  });

  it('état reçu après l’ouverture: relu, l’ordre des places en attendant', () => {
    let members: readonly [string, string] | null = null;
    const colors = characterColors(() => members, pc, mac);
    expect(colors[0]).toBe('#222222');
    members = ['mac', 'pc'];
    expect(colors[0]).toBe('#111111');
  });

  it('personnage d’un absent: la couleur de la place', () => {
    const colors = characterColors(() => ['mac', 'ancien'], mac, pc);
    expect([colors[0], colors[1]]).toEqual(['#111111', '#222222']);
  });
});
