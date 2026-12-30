// L'élision de « de » et « que » devant un prénom, réglée une fois dans `fill`.
import { describe, expect, it } from 'vitest';
import { fill, TEXTS } from '../src/interface/textes';
import { SHOP_TEXTS } from '../src/interface/boutique/textes';
import { DECO_TEXTS } from '../src/interface/deco/textes';
import { HISTOIRE_TEXTS } from '../src/interface/histoire/textes';
import { MUSIC_TEXTS } from '../src/interface/musique/textes';
import { FISHING_TEXTS } from '../src/interface/peche/textes';
import { ARCHIVE_TEXTS } from '../src/interface/rapprochements/textes';
import { TRAM_TEXTS } from '../src/interface/tramway/textes';
import { COMPAT_TEXTS } from '../src/reseau/compatibilite';

/** Chaque phrase écrite où « de » ou « que » précède le nom d'un joueur. */
const WRITTEN = [
  TEXTS,
  SHOP_TEXTS,
  DECO_TEXTS,
  HISTOIRE_TEXTS,
  MUSIC_TEXTS,
  FISHING_TEXTS,
  ARCHIVE_TEXTS,
  TRAM_TEXTS,
  COMPAT_TEXTS,
].flatMap(function strings(value: unknown): string[] {
  if (typeof value === 'string') return /\b(?:de|que) \{nom\}/i.test(value) ? [value] : [];
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(strings) : [];
});

const de = (nom: string | number): string => fill('Canne de {nom}', { nom });
const que = (nom: string | number): string => fill('dès que {nom} a lu', { nom });

describe('« de » et « que » devant ce qui les suit', () => {
  it.each(['Ada', 'Élodie', 'Inès', 'Hélène', 'ugo', 'Œdipe', 'E\u0301lodie'])(
    '%s: élidés',
    (nom) => {
      expect(de(nom)).toBe(`Canne d’${nom}`);
      expect(que(nom)).toBe(`dès qu’${nom} a lu`);
    },
  );

  it.each(['Zoé', 'Yann', 'Çelik', '8 h', 11, '« Ada »', ''])('%s: entiers', (nom) => {
    expect(de(nom)).toBe(`Canne de ${String(nom)}`);
    expect(que(nom)).toBe(`dès que ${String(nom)} a lu`);
  });

  it('garde la majuscule, les mots qui finissent pareil et une clé sans valeur', () => {
    expect(fill('De {nom} à {nom}', { nom: 'Ada' })).toBe('D’Ada à Ada');
    expect(fill('Que {nom} vienne', { nom: 'Ada' })).toBe('Qu’Ada vienne');
    expect(fill('Lorsque {nom} vient', { nom: 'Ada' })).toBe('Lorsque Ada vient');
    expect(fill('Le sac de {nom}', {})).toBe('Le sac de {nom}');
    expect(fill('de {de} h à {a} h', { de: 8, a: 11 })).toBe('de 8 h à 11 h');
  });

  it('chaque phrase écrite passe, avec un prénom à voyelle comme avec un autre', () => {
    expect(WRITTEN.length).toBeGreaterThanOrEqual(15);
    for (const text of WRITTEN) {
      expect(fill(text, { nom: 'Ada' }), text).toMatch(/\b(?:d|qu)’Ada/i);
      expect(fill(text, { nom: 'Ada' }), text).not.toMatch(/\b(?:de|que) Ada/i);
      expect(fill(text, { nom: 'Zoé' }), text).toMatch(/\b(?:de|que) Zoé/i);
    }
  });
});
