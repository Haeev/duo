/**
 * Table de musique: lecture, validation et références croisées (un morceau, un rythme, une tranche
 * ou un jingle nommé qui n'existe pas: l'erreur nomme le champ). Ajouter un morceau ou une règle =
 * des lignes de `donnees/musique.json` et les fichiers sous `assets/commun/son/musique/`.
 * Refus strict, pour les essais et les outils; en jeu: `lancement.ts`.
 */
import * as v from 'valibot';
import raw from './donnees/musique.json';
import { MusicTableSchema, type MusicTable, type When } from './schemas';

/** Une faute: le chemin de ce qui est en cause dans la table, et ce qu'on en dit. */
export interface MusicFault {
  readonly at: readonly (string | number)[];
  readonly text: string;
}

function crossFaults(table: MusicTable): readonly MusicFault[] {
  const faults: MusicFault[] = [];
  const roles = new Set(Object.values(table.tracks).flatMap((t) => Object.keys(t.stems)));
  const entries = <T extends { readonly id: string; readonly when: When }>(
    list: 'rules' | 'modifiers',
    items: readonly T[],
    more: (item: T, say: (text: string) => void) => void,
  ): void => {
    items.forEach((item, i) => {
      const say = (text: string): void => {
        faults.push({ at: [list, i], text: `${list}.${String(i)} (${item.id}): ${text}` });
      };
      more(item, say);
      for (const band of item.when.bands ?? [])
        if (!(band in table.bands)) say(`tranche inconnue « ${band} »`);
    });
  };
  entries('rules', table.rules, (rule, say) => {
    if (rule.play !== null && !(rule.play in table.tracks)) say(`morceau inconnu « ${rule.play} »`);
    if (!(rule.pacing in table.pacings)) say(`rythme inconnu « ${rule.pacing} »`);
    for (const id of rule.without ?? [])
      if (!table.modifiers.some((modifier) => modifier.id === id)) say(`couche inconnue « ${id} »`);
  });
  entries('modifiers', table.modifiers, (modifier, say) => {
    for (const stem of Object.keys(modifier.stemsDb))
      if (!roles.has(stem)) say(`tige inconnue « ${stem} »`);
  });
  table.jingleRules.forEach((rule, i) => {
    if (!(rule.jingle in table.jingles))
      faults.push({
        at: ['jingleRules', i],
        text: `jingleRules.${String(i)}: jingle inconnu « ${rule.jingle} »`,
      });
  });
  for (const band of table.placeMusic.nightBands)
    if (!(band in table.bands))
      faults.push({ at: ['placeMusic'], text: `placeMusic: tranche inconnue « ${band} »` });
  if (!(table.placeMusic.pacing in table.pacings))
    faults.push({
      at: ['placeMusic'],
      text: `placeMusic: rythme inconnu « ${table.placeMusic.pacing} »`,
    });
  for (const [place, jingle] of Object.entries(table.arrivals))
    if (!(jingle in table.jingles))
      faults.push({
        at: ['arrivals', place],
        text: `arrivals.${place}: jingle inconnu « ${jingle} »`,
      });
  return faults;
}

/** Lit une table: elle-même, ou toutes ses fautes. */
export function readMusicTable(
  data: unknown,
): { readonly table: MusicTable } | { readonly faults: readonly MusicFault[] } {
  const result = v.safeParse(MusicTableSchema, data);
  if (!result.success)
    return {
      faults: result.issues.map((issue) => {
        const at = (issue.path ?? []).map(({ key }) =>
          typeof key === 'number' ? key : String(key),
        );
        const where = at.length === 0 ? '(racine)' : at.join('.');
        return { at, text: `musique.json: ${where}: ${issue.message}` };
      }),
    };
  const faults = crossFaults(result.output);
  return faults.length > 0 ? { faults } : { table: result.output };
}

/** Valide une table et ses références croisées; lève une erreur qui liste toutes les fautes. */
export function parseMusicTable(data: unknown): MusicTable {
  const read = readMusicTable(data);
  if ('table' in read) return read.table;
  const lines = read.faults.map((fault) => fault.text);
  throw new Error(`Table de musique invalide:\n${lines.join('\n')}`);
}

/** Table du jeu, lue une fois. */
export function loadMusicTable(): MusicTable {
  return parseMusicTable(raw);
}
