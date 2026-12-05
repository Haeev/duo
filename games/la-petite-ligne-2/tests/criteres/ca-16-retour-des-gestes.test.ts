// CA-16: chaque action de la liste des gestes a un son, une animation de l'objet touché et des
// particules, déclenchés en moins de 0,1 s. Inventaire automatique de ce qui se déclare dans les
// données et les réglages (le ressenti en 0,1 s se juge sur les vraies machines). La liste des
// gestes: les clips des ressources du monde (`commun/ressources`) et des briques de meubles
// (`commun/meubles`), qui jouent `gesture_started` puis `gesture_done`.
import { describe, expect, it } from 'vitest';
import events from '../../src/audio/donnees/evenements.json';
import sounds from '../../src/audio/donnees/sons.json';
import { HARVEST_LOOK } from '../../src/rendu/lieu/reglages-recoltes';
import { dataWhere, nodes } from './outils';

interface Rule {
  on: string;
  where?: Record<string, unknown>;
  sound: string;
  delay?: number;
}
const rules = events.rules as Rule[];
const GESTURE_EVENTS = ['gesture_started', 'gesture_done'];

/** Chaque clip de geste, avec un fichier qui le déclare. */
function gestureClips(): Map<string, string[]> {
  const clips = new Map<string, string[]>();
  const sources = dataWhere((p) => /^commun\/(ressources|meubles)\//.test(p));
  for (const [file, content] of sources)
    for (const { path, node } of nodes(content)) {
      if (!path.endsWith('/clip') || typeof node !== 'string') continue;
      clips.set(node, [...(clips.get(node) ?? []), file]);
    }
  return clips;
}

const clips = gestureClips();
const dedicated = (clip: string): Rule | undefined =>
  rules.find((r) => GESTURE_EVENTS.includes(r.on) && r.where?.clip === clip);
const generic = rules.find((r) => r.on === 'gesture_done' && r.where === undefined);

/** Champs de données ou de réglages qui déclarent une réaction de l'objet touché ou des particules. */
function declared(pattern: RegExp): string[] {
  const found: string[] = [];
  const sources: [string, unknown][] = [
    ...dataWhere((p) => /^commun\/(ressources|meubles|gestes)\//.test(p)),
    ['rendu/lieu/reglages-recoltes.ts (HARVEST_LOOK)', HARVEST_LOOK],
  ];
  for (const [file, content] of sources)
    for (const { path } of nodes(content)) {
      const key = path.split('/').pop() ?? '';
      if (pattern.test(key)) found.push(`${file} ${path}`);
    }
  return found;
}

const sorted = (set: Iterable<string>): string[] => [...set].sort();

describe('CA-16: retour des gestes', () => {
  it('la liste des gestes est lue dans les données (au moins huit clips)', () => {
    expect(sorted(clips.keys())).toEqual(expect.arrayContaining(['pickup', 'chop', 'dig', 'wash']));
    expect(clips.size).toBeGreaterThanOrEqual(8);
  });

  it('chaque geste a un son (dédié ou, à défaut, le son de réussite de fin de geste), qui existe', () => {
    expect(generic).toBeDefined();
    for (const clip of clips.keys()) {
      const rule = dedicated(clip) ?? generic;
      expect(rule, clip).toBeDefined();
      expect(Object.keys(sounds), clip).toContain(rule?.sound);
    }
  });

  it('le son d’un geste part avec l’événement, sans délai (moins de 0,1 s)', () => {
    const late = rules.filter((r) => GESTURE_EVENTS.includes(r.on) && (r.delay ?? 0) >= 0.1);
    expect(late).toEqual([]);
  });

  // Écart constaté: seuls `wash` (début) et `pickup` (fin) ont une règle à eux; tous les autres
  // gestes retombent sur le même son de réussite (`reussite`).
  it.fails('chaque geste a son propre son (règle dédiée dans `evenements.json`)', () => {
    const without = sorted(clips.keys()).filter((clip) => dedicated(clip) === undefined);
    expect(without).toEqual([]);
  });

  // Écart constaté: aucun champ des ressources, meubles, gestes ni des réglages de récolte ne
  // déclare une réaction de l'objet touché (arbre qui tremble, terre qui saute, eau qui éclabousse).
  it.fails('une animation de l’objet touché est déclarée dans les données ou les réglages', () => {
    expect(declared(/anim(?!al)|react|shake|tremble|bounce|wobble|jolt|squash|^hit/i)).not.toEqual(
      [],
    );
  });

  // Écart constaté: aucune particule (feuilles, gouttes, étoiles) n'est déclarée par geste.
  it.fails('des particules sont déclarées pour les gestes dans les données ou les réglages', () => {
    expect(declared(/particle|particule|burst|spark|leaves|feuille|goutte/i)).not.toEqual([]);
  });
});
