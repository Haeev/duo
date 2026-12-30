// La date d'un rendez-vous, comme l'horloge l'affiche (question 76): le jour de la saison, sans le numéro
// du jour, et « 1er » le premier.
import { expect, it } from 'vitest';
import { dateText, returnText } from '../src/simulation/quetes/retour';
import { aubruneContent } from './aides-scenes';

const plain = (text: string): string => text.replaceAll('\u00a0', ' ');

it.each([
  [1, 'le 1er du printemps'],
  [2, 'le 2 du printemps'],
  [15, 'le 1er de l’été'],
  [55, 'le 13 de l’hiver'],
])('jour %i: « %s »', (day, said) => {
  expect(plain(dateText(aubruneContent(), day))).toBe(said);
});

it('un rendez-vous donne la même date, sans numéro de jour', () => {
  const date = { day: 1, season: 'autumn', nextYear: true } as const;
  expect(plain(returnText({ date, minute: 600, opens: true }))).toBe(
    'rendez-vous l’an prochain, le 1er de l’automne, à 10 h',
  );
});
