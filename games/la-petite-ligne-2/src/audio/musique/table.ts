/**
 * Table de musique: lecture, validation et références croisées (un morceau, un rythme, une tranche
 * ou un jingle nommé qui n'existe pas: l'erreur nomme le champ). Ajouter un morceau ou une règle =
 * des lignes de `donnees/musique.json` et les fichiers sous `assets/commun/son/musique/`.
 * Refus strict, pour les essais et les outils; en jeu: `lancement.ts`.
 */
import * as v from 'valibot';
import { issuePath, issueText, type FaultPath } from '../reparation';
import raw from './donnees/musique.json';
import { isMechanical, trimmedQuiet } from './rythme';
import { MusicTableSchema, type MusicTable, type When } from './schemas';

/** Une faute: le chemin de ce qui est en cause dans la table, et ce qu'on en dit. */
export interface MusicFault {
  readonly at: FaultPath;
  readonly text: string;
  /**
   * Référence morte sans conséquence (une couche, un rythme, une tranche ou un jingle absents): ce
   * qui la porte joue quand même, sans elle.
   */
  readonly harmless?: boolean;
}

/** Un rythme dont une borne serait rognée sans un mot, ou à l'envers. */
function pacingFaults(table: MusicTable): readonly MusicFault[] {
  return Object.entries(table.pacings).flatMap(([id, rhythm]): MusicFault[] => {
    if (rhythm === null) return [];
    const at = ['pacings', id];
    const ranges = [rhythm.playSeconds, rhythm.quietSeconds];
    if (ranges.some(([low, high]) => low > high))
      return [{ at, text: `pacings.${id}: bornes à l'envers` }];
    const [low, high] = trimmedQuiet(rhythm);
    const [least, most] = rhythm.quietSeconds;
    if (low === least && high === most) {
      if (!isMechanical(rhythm)) return [];
      const text = `pacings.${id}: le silence varie autant que le jeu, tous reviendraient au même intervalle: resserre-le`;
      return [{ at, text, harmless: true }];
    }
    const text = `pacings.${id}: le silence varie plus que le jeu, il tiendrait de ${String(low)} à ${String(high)} s: écris ces bornes`;
    return [{ at, text, harmless: true }];
  });
}

function crossFaults(table: MusicTable): readonly MusicFault[] {
  const faults: MusicFault[] = [];
  const roles = new Set(Object.values(table.tracks).flatMap((t) => Object.keys(t.stems)));
  const entries = <T extends { readonly id: string; readonly when: When }>(
    list: 'rules' | 'modifiers',
    items: readonly T[],
    more: (item: T, say: (text: string, harmless?: boolean) => void) => void,
  ): void => {
    items.forEach((item, i) => {
      const say = (text: string, harmless = true): void => {
        faults.push({
          at: [list, i],
          text: `${list}.${String(i)} (${item.id}): ${text}`,
          harmless,
        });
      };
      more(item, say);
      for (const band of item.when.bands ?? [])
        if (!(band in table.bands)) say(`tranche inconnue « ${band} »`);
    });
  };
  entries('rules', table.rules, (rule, say) => {
    if (rule.play !== null && !(rule.play in table.tracks))
      say(`morceau inconnu « ${rule.play} »`, false);
    if (!(rule.pacing in table.pacings)) say(`rythme inconnu « ${rule.pacing} »`);
    for (const id of rule.without ?? [])
      if (!table.modifiers.some((modifier) => modifier.id === id)) say(`couche inconnue « ${id} »`);
  });
  entries('modifiers', table.modifiers, (modifier, say) => {
    for (const stem of Object.keys(modifier.stemsDb))
      if (!roles.has(stem)) say(`tige inconnue « ${stem} »`);
  });
  faults.push(...pacingFaults(table));
  table.jingleRules.forEach((rule, i) => {
    if (!(rule.jingle in table.jingles))
      faults.push({
        at: ['jingleRules', i],
        text: `jingleRules.${String(i)}: jingle inconnu « ${rule.jingle} »`,
        harmless: true,
      });
  });
  for (const band of table.placeMusic.nightBands)
    if (!(band in table.bands))
      faults.push({
        at: ['placeMusic'],
        text: `placeMusic: tranche inconnue « ${band} »`,
        harmless: true,
      });
  if (!(table.placeMusic.pacing in table.pacings))
    faults.push({
      at: ['placeMusic'],
      text: `placeMusic: rythme inconnu « ${table.placeMusic.pacing} »`,
      harmless: true,
    });
  for (const [place, jingle] of Object.entries(table.arrivals))
    if (!(jingle in table.jingles))
      faults.push({
        at: ['arrivals', place],
        text: `arrivals.${place}: jingle inconnu « ${jingle} »`,
        harmless: true,
      });
  return faults;
}

/** Lit une table: `table` nulle si sa forme est fautive, et toutes ses fautes. */
export function readMusicTable(data: unknown): {
  readonly table: MusicTable | null;
  readonly faults: readonly MusicFault[];
} {
  const result = v.safeParse(MusicTableSchema, data);
  if (result.success) return { table: result.output, faults: crossFaults(result.output) };
  return {
    table: null,
    faults: result.issues.map((issue) => ({
      at: issuePath(issue),
      text: issueText('musique.json', issue),
    })),
  };
}

/** Valide une table et ses références croisées; lève une erreur qui liste toutes les fautes. */
export function parseMusicTable(data: unknown): MusicTable {
  const { table, faults } = readMusicTable(data);
  if (table !== null && faults.length === 0) return table;
  throw new Error(`Table de musique invalide:\n${faults.map((fault) => fault.text).join('\n')}`);
}

/** Table du jeu, lue une fois. */
export function loadMusicTable(): MusicTable {
  return parseMusicTable(raw);
}
