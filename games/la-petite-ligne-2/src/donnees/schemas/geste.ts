/**
 * Gestes d'activité (`donnees/commun/gestes/<id>.json`, gabarit `_gabarits/geste.jsonc`): ce que
 * fait le corps pendant une activité qui dure (pêcher, cuisiner, scier, jouer, pomper la draisine),
 * et l'outil qu'il tient. Un geste se rattache à une brique d'activité nommée (`activity`), lue
 * dans l'état partagé par le rendu (`src/rendu/personnages/activites.ts`): les deux machines
 * jouent le même geste. `match` précise la brique (le poste, l'étape, l'objet en main); le geste le
 * plus précis qui correspond l'emporte. Le clip est écrit dans `assets-src/personnages/gestes.py`,
 * l'outil dans `assets-src/objets/en_main.toml`: aucun code à toucher pour un geste de plus.
 */
import * as v from 'valibot';
import { IdSchema, TextSchema } from './communs';

/**
 * Briques d'activité et ce que leur `match` peut préciser:
 * - `gesture`: le geste d'une brique d'action en cours (clip de la brique, type du meuble visé);
 * - `fish`: la ligne à l'eau (phase `cast`, `wait`, `fight` ou `net`, canne en main);
 * - `cook`: une préparation au poste (`station`, étape en cours `step`);
 * - `craft`: un ouvrage à un poste de l'atelier, pendant les coups (`station`);
 * - `perform`: un air joué (instrument en main, `item`);
 * - `ride`: à bord d'un véhicule de voie (`drive`: sa conduite, `vehicle`); l'instant du clip suit
 *   la bascule affichée du balancier.
 */
export const ACTIVITY_PARAMS = {
  gesture: ['clip', 'prop'],
  fish: ['phase', 'item'],
  cook: ['station', 'step'],
  craft: ['station'],
  perform: ['item'],
  ride: ['drive', 'vehicle'],
} as const;
export type ActivityId = keyof typeof ACTIVITY_PARAMS;
export const ACTIVITY_IDS = Object.keys(ACTIVITY_PARAMS) as readonly ActivityId[];

export const GestureDefSchema = v.pipe(
  v.strictObject({
    schema: v.literal(1),
    id: IdSchema,
    /** Pourquoi ce geste, cette main, cet outil (règle de cohérence du studio). */
    pourquoi: TextSchema,
    activity: v.picklist(ACTIVITY_IDS),
    /** Paramètres de la brique à égaler (tous); absent: tout le temps de l'activité. */
    match: v.optional(v.record(v.string(), IdSchema), {}),
    /** Clip de `body.glb` (gestes.py). */
    clip: IdSchema,
    /** Outil montré pendant le geste (`en-main.json`); `null`: mains nues, l'objet en main se range. */
    tool: v.nullable(
      v.strictObject({ model: IdSchema, hand: v.optional(v.picklist(['right', 'left']), 'right') }),
    ),
  }),
  v.check(
    (g) =>
      Object.keys(g.match).every((k) =>
        (ACTIVITY_PARAMS[g.activity] as readonly string[]).includes(k),
      ),
    'match: paramètre inconnu pour cette activité (voir ACTIVITY_PARAMS)',
  ),
);
export type GestureDef = v.InferOutput<typeof GestureDefSchema>;
