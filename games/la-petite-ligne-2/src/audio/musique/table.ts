/**
 * Table de musique: lecture, validation et références croisées (un morceau, un rythme, une tranche
 * ou un jingle nommé qui n'existe pas: l'erreur nomme le champ). Ajouter un morceau ou une règle =
 * des lignes de `donnees/musique.json` et les fichiers sous `assets/commun/son/musique/`.
 */
import * as v from 'valibot';
import raw from './donnees/musique.json';
import { MusicTableSchema, type MusicTable, type When } from './schemas';

/** Valide une table et ses références croisées; lève une erreur qui liste toutes les fautes. */
export function parseMusicTable(data: unknown): MusicTable {
  const result = v.safeParse(MusicTableSchema, data);
  if (!result.success) {
    const lines = result.issues.map((issue) => {
      const path = (issue.path ?? []).map((item) => String(item.key)).join('.');
      return `musique.json: ${path === '' ? '(racine)' : path}: ${issue.message}`;
    });
    throw new Error(`Table de musique invalide:\n${lines.join('\n')}`);
  }
  const table = result.output;
  const problems: string[] = [];
  const roles = new Set(Object.values(table.tracks).flatMap((t) => Object.keys(t.stems)));
  const zones = new Set(Object.values(table.zones).flatMap((names) => Object.values(names)));
  const checkWhen = (when: When, where: string): void => {
    for (const zone of when.zones ?? [])
      if (!zones.has(zone)) problems.push(`${where}: zone inconnue « ${zone} »`);
    // Une zone n'existe que dans son lieu: chaque lieu de la règle doit en avoir une, et chaque
    // zone un lieu, sinon ce couple ne jouerait jamais.
    if (when.zones !== undefined && when.places !== undefined) {
      const named = when.places.map((place) => new Set(Object.values(table.zones[place] ?? {})));
      when.places.forEach((place, i) => {
        if (!when.zones?.some((zone) => named[i]?.has(zone)))
          problems.push(`${where}: « ${place} » n'a aucune zone de la règle`);
      });
      for (const zone of when.zones)
        if (zones.has(zone) && !named.some((names) => names.has(zone)))
          problems.push(`${where}: aucun lieu de la règle n'a la zone « ${zone} »`);
    }
    for (const band of when.bands ?? [])
      if (!(band in table.bands)) problems.push(`${where}: tranche inconnue « ${band} »`);
  };
  table.rules.forEach((rule, i) => {
    const where = `rules.${String(i)} (${rule.id})`;
    if (rule.play !== null && !(rule.play in table.tracks))
      problems.push(`${where}: morceau inconnu « ${rule.play} »`);
    if (!(rule.pacing in table.pacings))
      problems.push(`${where}: rythme inconnu « ${rule.pacing} »`);
    checkWhen(rule.when, where);
  });
  table.modifiers.forEach((modifier, i) => {
    const where = `modifiers.${String(i)} (${modifier.id})`;
    checkWhen(modifier.when, where);
    for (const stem of Object.keys(modifier.stemsDb))
      if (!roles.has(stem)) problems.push(`${where}: tige inconnue « ${stem} »`);
  });
  table.jingleRules.forEach((rule, i) => {
    if (!(rule.jingle in table.jingles))
      problems.push(`jingleRules.${String(i)}: jingle inconnu « ${rule.jingle} »`);
  });
  for (const band of table.placeMusic.nightBands)
    if (!(band in table.bands)) problems.push(`placeMusic: tranche inconnue « ${band} »`);
  if (!(table.placeMusic.pacing in table.pacings))
    problems.push(`placeMusic: rythme inconnu « ${table.placeMusic.pacing} »`);
  for (const [place, jingle] of Object.entries(table.arrivals))
    if (!(jingle in table.jingles))
      problems.push(`arrivals.${place}: jingle inconnu « ${jingle} »`);
  if (problems.length > 0) throw new Error(`Table de musique invalide:\n${problems.join('\n')}`);
  return table;
}

/** Table du jeu, lue une fois. */
export function loadMusicTable(): MusicTable {
  return parseMusicTable(raw);
}
