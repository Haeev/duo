/**
 * Lecture, sous Node, de ce que le contrôle de cohérence lit hors du plan: fiches de meubles
 * (`donnees/commun/meubles/`), règles de pose (`donnees-src/pose/`), et ce qu'un logement dit
 * d'un intérieur (pièces où le joueur pose, meubles déjà posés à son arrivée). Les modules purs
 * (`pose.ts`, `coherence.ts`) ne touchent à aucun fichier: une page leur passe les mêmes données.
 * Les ensembles se lisent avec le contexte de la chaîne (`chargerEnsembles` de `source.ts`).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import { DEFAULT_ROOM_STYLE, ROOM_STYLES } from '../../src/rendu/lieu/reglages-pieces.ts';
import type { Complements, MeublePose, ZoneJoueur } from './coherence.ts';
import {
  FamillesSchema,
  fautesDonneesPose,
  FonctionsSchema,
  lireFichePose,
  ReglesSchema,
  type DonneesPose,
  type FichePose,
  type HauteursPose,
} from './pose.ts';
import { ErreurPlan, validerFichier, type Interieur } from './schema.ts';
import { dossierLieu, PAQUET } from './source.ts';

function lireJson(file: string, chemin: string): unknown {
  if (!existsSync(file)) throw new ErreurPlan([`${chemin}: fichier absent`]);
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch (error) {
    throw new ErreurPlan([`${chemin}: JSON illisible (${String(error)})`]);
  }
}

function fichiersJson(dossier: string): string[] {
  return existsSync(dossier)
    ? readdirSync(dossier)
        .filter((name) => name.endsWith('.json'))
        .sort()
    : [];
}

/** Dossier des règles de pose (hors du jeu: rien n'en est embarqué). */
export function dossierPose(paquet: string = PAQUET): string {
  return path.join(paquet, 'donnees-src', 'pose');
}

/** Les fiches de meubles du jeu, telles que le contrôle les lit. */
export function chargerFichesPose(paquet: string = PAQUET): Map<string, FichePose> {
  const fiches = new Map<string, FichePose>();
  const dossier = path.join(paquet, 'donnees', 'commun', 'meubles');
  for (const name of fichiersJson(dossier)) {
    const id = name.slice(0, -'.json'.length);
    const chemin = `donnees/commun/meubles/${name}`;
    const fiche = lireFichePose(id, lireJson(path.join(dossier, name), chemin));
    if (fiche === null)
      throw new ErreurPlan([
        `${chemin}: fiche sans « size », sans « solid » ou « placement » mal formé`,
      ]);
    fiches.set(id, fiche);
  }
  return fiches;
}

/** Ce que le contrôle lit d'un modèle livré: sa hauteur (haut) et son bas, en mètres. */
const ModeleLivre = v.object({
  size: v.object({ h: v.number() }),
  bottom: v.optional(v.number()),
});

/**
 * Les hauteurs des objets pendus: plafond de chaque style de pièce (les réglages du rendu, la même
 * source que le dessin) et longueur pendante du modèle de chaque fiche (`decors.json`).
 */
export function chargerHauteursPose(paquet: string = PAQUET): HauteursPose {
  const manifeste = lireJson(
    path.join(paquet, 'assets', 'commun', 'decors', 'decors.json'),
    'assets/commun/decors/decors.json',
  );
  const modeles =
    typeof manifeste === 'object' && manifeste !== null && 'models' in manifeste
      ? (manifeste.models as Readonly<Record<string, unknown>>)
      : {};
  const longueurs = new Map<string, number>();
  const dossier = path.join(paquet, 'donnees', 'commun', 'meubles');
  for (const name of fichiersJson(dossier)) {
    const fiche = lireJson(path.join(dossier, name), `donnees/commun/meubles/${name}`);
    const model =
      typeof fiche === 'object' && fiche !== null && 'model' in fiche ? fiche.model : undefined;
    if (typeof model !== 'string' || !Object.hasOwn(modeles, model)) continue;
    const lu = v.safeParse(ModeleLivre, modeles[model]);
    if (lu.success)
      longueurs.set(name.slice(0, -'.json'.length), lu.output.size.h - (lu.output.bottom ?? 0));
  }
  const plafonds = Object.fromEntries(
    Object.entries(ROOM_STYLES).map(([style, s]) => [style, s.height]),
  );
  return { plafonds, styleParDefaut: DEFAULT_ROOM_STYLE, longueurs };
}

/** Fiches, familles, fonctions et réglages: tout ce que le contrôle lit hors du plan. Lève `ErreurPlan`. */
export function chargerDonneesPose(paquet: string = PAQUET): DonneesPose {
  const dossier = dossierPose(paquet);
  const lire = <const TSchema extends v.GenericSchema>(
    schema: TSchema,
    name: string,
  ): v.InferOutput<TSchema> =>
    validerFichier(schema, lireJson(path.join(dossier, name), `pose/${name}`), `pose/${name}`);
  const donnees: DonneesPose = {
    fiches: chargerFichesPose(paquet),
    familles: lire(FamillesSchema, 'familles.json'),
    fonctions: lire(FonctionsSchema, 'fonctions.json'),
    regles: lire(ReglesSchema, 'regles.json'),
    hauteurs: chargerHauteursPose(paquet),
  };
  const fautes = fautesDonneesPose(donnees);
  if (fautes.length > 0) throw new ErreurPlan(fautes);
  return donnees;
}

/** Ce que le contrôle lit d'un logement du jeu (`donnees/lieux/<lieu>/logements/<id>.json`). */
const Logement = v.object({
  id: v.string(),
  rooms: v.array(
    v.object({
      id: v.string(),
      name: v.string(),
      area: v.object({ x: v.number(), y: v.number(), w: v.number(), h: v.number() }),
      unlocks: v.array(v.string()),
    }),
  ),
  furnished: v.optional(
    v.array(
      v.object({
        prop: v.string(),
        x: v.number(),
        y: v.number(),
        rotation: v.picklist([0, 1, 2, 3]),
      }),
    ),
  ),
});
export type LogementLu = v.InferOutput<typeof Logement>;

/** Les logements d'un lieu. Un fichier illisible est une faute. */
export function chargerLogements(lieu: string, paquet: string = PAQUET): LogementLu[] {
  const dossier = path.join(dossierLieu(lieu, paquet), 'logements');
  return fichiersJson(dossier).map((name) => {
    const chemin = `donnees/lieux/${lieu}/logements/${name}`;
    return lireLogement(lireJson(path.join(dossier, name), chemin), chemin);
  });
}

/** Un logement déjà lu (l'Atelier le tient en mémoire, tel qu'il serait après ses opérations). */
export function lireLogement(data: unknown, chemin: string): LogementLu {
  const lu = v.safeParse(Logement, data);
  if (!lu.success) throw new ErreurPlan([`${chemin}: logement illisible`]);
  return lu.output;
}

/**
 * Ce que les logements disent d'un intérieur, dans son repère: les pièces où le joueur pose ses
 * meubles (avec ce qu'elles débloquent) et les meubles déjà posés à son arrivée (`furnished`).
 * Un logement est écrit dans le repère du lieu: l'intérieur y est à sa place d'annexe.
 */
export function complementsLogements(
  interieur: Interieur,
  logements: readonly LogementLu[],
): Required<Pick<Complements, 'zonesJoueur' | 'posesJoueur'>> {
  const { x: ax, y: ay } = interieur.annexe;
  const dedans = (x: number, y: number): boolean =>
    x >= ax && x <= ax + interieur.largeur && y >= ay && y <= ay + interieur.hauteur;
  const zonesJoueur: ZoneJoueur[] = [];
  const posesJoueur: MeublePose[] = [];
  for (const logement of logements) {
    for (const room of logement.rooms) {
      const { x, y, w, h } = room.area;
      if (!dedans(x, y) || !dedans(x + w, y + h)) continue;
      zonesJoueur.push({
        id: `${logement.id}.${room.id}`,
        nom: room.name,
        rect: [x - ax, y - ay, w, h],
        fonctions: room.unlocks,
      });
    }
    (logement.furnished ?? []).forEach((pose, index) => {
      if (!dedans(pose.x, pose.y)) return;
      posesJoueur.push({
        id: `${logement.id}.pose-${String(index + 1)}`,
        type: pose.prop,
        x: pose.x - ax,
        y: pose.y - ay,
        rotation: pose.rotation,
      });
    });
  }
  return { zonesJoueur, posesJoueur };
}
