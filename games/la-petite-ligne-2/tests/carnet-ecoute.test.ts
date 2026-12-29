// Bouton « Écouter » d'un air du carnet (relecture IK04): éteint, raison dite, tant que la cloche sonne.
import { describe, expect, it } from 'vitest';
import { collectionsModel, type ListenPort } from '../src/interface/carnet/collections';
import { fakeCollections } from '../src/interface/carnet/fictif';

const families = fakeCollections();
const music = families.findIndex((view) => view.family === 'music');
const air = families[music]?.entries.findIndex((entry) => entry.found) ?? -1;

const state = (port: Partial<ListenPort>): string | undefined => {
  const full: ListenPort = {
    can: () => true,
    play: () => undefined,
    stop: () => undefined,
    current: () => null,
    ...port,
  };
  return collectionsModel(families, music, air, full).detail?.listen;
};

describe('bouton « Écouter »', () => {
  it('attend la fin des coups, puis se rallume', () => {
    let tolling = true;
    const waits = (): boolean => tolling;
    expect(state({ waits })).toBe('waiting');
    tolling = false;
    expect(state({ waits })).toBe('play');
  });

  it('un air sans enregistrement le dit toujours, cloche ou non', () => {
    expect(state({ can: () => false, waits: () => true })).toBe('missing');
    expect(state({})).toBe('play');
  });
});
