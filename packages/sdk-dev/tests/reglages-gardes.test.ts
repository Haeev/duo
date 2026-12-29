// Réglages du jeu gardés par la coque (`?reglages=gardes`): option éteinte, une clé par vue.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLocalGameStorage, keepsGameSettings } from '../src/coque/stockages';

describe('réglages gardés par la coque', () => {
  const table = new Map<string, string>();
  beforeEach(() => {
    table.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => table.get(key) ?? null,
      setItem: (key: string, value: string) => void table.set(key, value),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("n'est allumé que sur demande de l'adresse", () => {
    expect(keepsGameSettings('')).toBe(false);
    expect(keepsGameSettings('?hote=Ada')).toBe(false);
    expect(keepsGameSettings('?hote=Ada&reglages=gardes')).toBe(true);
  });

  it('les deux vues d’un même navigateur gardent chacune les leurs', () => {
    createLocalGameStorage('jeu', 'host').write({ volume: '0.3' });
    createLocalGameStorage('jeu', 'guest').write({ volume: '0.9' });
    expect(createLocalGameStorage('jeu', 'host').read()).toEqual({ volume: '0.3' });
    expect(createLocalGameStorage('jeu', 'guest').read()).toEqual({ volume: '0.9' });
    expect(createLocalGameStorage('jeu').read()).toEqual({});
  });

  it('un texte abîmé donne des réglages vides', () => {
    table.set('duo-sdk-dev:jeu:reglages', '{pas du json');
    expect(createLocalGameStorage('jeu').read()).toEqual({});
  });
});
