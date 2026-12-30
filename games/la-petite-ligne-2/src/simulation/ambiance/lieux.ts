/**
 * Ce que chaque lieu fait entendre (`places` d'`ambiances.json`): ses couches, et les silences de ses
 * scènes. Lu par l'hôte, qui annonce ces silences, et par le moteur du son: la forme vit donc ici, loin
 * de tout ce qui joue (`tests/ambiance-pure.test.ts`).
 */
import * as v from 'valibot';
import { readRepaired } from '../../audio/reparation';
import { FiniteSchema, IdSchema, IntSchema } from '../../donnees/schemas/communs';

/** Un silence écrit pour une scène: l'ambiance du lieu se retire, pour les deux joueurs à la fois. */
const HushSchema = v.strictObject({
  scene: IdSchema,
  /** À partir de ce temps de la scène (le premier est 0). */
  fromBeat: v.exactOptional(v.pipe(IntSchema, v.minValue(0), v.maxValue(200)), 0),
  /** Tant de secondes après lui. */
  afterSeconds: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(120)), 0),
  /** Durée, en secondes entières: l'annonce de l'hôte compte ainsi. */
  seconds: v.pipe(IntSchema, v.minValue(1), v.maxValue(120)),
});

/** Un lieu absent est muet: il n'emprunte rien. */
export const PlacesSchema = v.record(
  IdSchema,
  v.strictObject({
    /** Couches de jour et de nuit, par leur nom dans `layers`. */
    layers: v.pipe(v.array(IdSchema), v.maxLength(6)),
    silences: v.exactOptional(v.pipe(v.array(HushSchema), v.maxLength(20)), []),
  }),
);
export type AmbiencePlaces = v.InferOutput<typeof PlacesSchema>;

/** Les lieux de la table, pour l'hôte. Une faute coûte son lieu; c'est le moteur du son qui la dit. */
export function readPlaces(raw: { readonly places: unknown }): AmbiencePlaces {
  const read = readRepaired(
    v.strictObject({ places: PlacesSchema }),
    'ambiances.json',
    { places: raw.places },
    { entries: { places: 2 }, safe: { places: {} } },
  );
  return read.table.places;
}
