/**
 * Lecture et contrôle des données. Un contenu = un fichier: ajouter un objet, un meuble, un
 * habitant ou un lieu, c'est ajouter un fichier (ou un dossier), sans rien inscrire ailleurs.
 * Chaque fichier passe son schéma, puis `valider.ts` contrôle ce qui relie les fichiers. Une
 * donnée fausse arrête le chargement avec le chemin du fichier et du champ: jamais de valeur de
 * secours silencieuse.
 */
import { withInheritedPresence } from './poses';
import * as v from 'valibot';
import { NeedsFileSchema, type NeedsFile } from './schemas/besoins';
import { ShopSchema, type ShopDef } from './schemas/commerce';
import { DialogueSchema, type DialogueDef } from './schemas/dialogue';
import { VillagerSchema, type VillagerDef } from './schemas/habitant';
import { withInteriors } from './carte';
import { DOORS, withSillObjects } from './seuils';
import {
  InteriorSchema,
  MapSchema,
  PlaceSchema,
  type InteriorDef,
  type MapDef,
  type PlaceDef,
} from './schemas/lieu';
import { HousingSchema, type HousingDef } from './schemas/logement';
import {
  LetterSchema,
  OrderDeskSchema,
  OrderTableSchema,
  type LetterDef,
  type OrderDeskDef,
  type OrderTableDef,
} from './schemas/commande';
import {
  RequestSchema,
  RequestSettingsSchema,
  type RequestDef,
  type RequestSettingsDef,
} from './schemas/demande';
import { requestDialogue } from './demandes';
import { PropSchema, type PropDef } from './schemas/meuble';
import { ItemSchema, type ItemDef } from './schemas/objets';
import {
  CatalogueSchema,
  MorphologiesSchema,
  type Catalogue,
  type Morphologies,
  type PieceDef,
} from './schemas/personnage';
import { CatchSchema, type CatchDef } from './schemas/prise';
import { QuestLineSchema, type QuestLineDef } from './schemas/quete';
import { PlanSchema, type PlanDef } from './schemas/plan';
import { RecipeSchema, type RecipeDef } from './schemas/recette';
import { CropSchema, ResourceSchema, type CropDef, type ResourceDef } from './schemas/recolte';
import { SceneSchema, type SceneDef } from './schemas/scene';
import { RailVehicleSchema, type RailVehicleDef } from './schemas/vehicule';
import { RailRaceSchema, type RailRaceDef } from './schemas/course';
import { CrowdSchema, type CrowdDef } from './schemas/foule';
import { crowdProblems } from './valider-foule';
import { crowdSolids, type CrowdBox, type CrowdPropSize } from '../simulation/foule/carte';
import {
  CafeGameSchema,
  CafeLinesSchema,
  type CafeGameDef,
  type CafeLinesDef,
} from './schemas/jeu-de-cafe';
import {
  ClientTypeSchema,
  ServiceSchema,
  type ClientTypeDef,
  type ServiceDef,
} from './schemas/service';
import { SpeciesSchema, type SpeciesDef } from './schemas/elevage';
import { SettingsSchema, type Settings } from './schemas/reglages';
import { BagsFileSchema, type BagsFile } from './schemas/sacs';
import { PlayableAirSchema, type PlayableAirDef } from './schemas/air';
import { GestureDefSchema, type GestureDef } from './schemas/geste';
import { GestureFeedbackSchema, type GestureFeedbackDef } from './schemas/retour-geste';
import {
  loadTimeAndBook,
  validateTimeAndBook,
  type BookContent,
  type TimeContent,
} from './charger-temps';
import { validateContent } from './valider';
import { validateGestures } from './valider-gestes';

type ById<T> = Readonly<Record<string, T>>;

/** Un lieu: un dossier autonome branché sur le socle commun. */
/** Taille et solidité d'un meuble, pour la foule. */
function propSize(props: ById<PropDef>): (type: string) => CrowdPropSize | undefined {
  return (type) => {
    const prop = props[type];
    return prop === undefined ? undefined : { w: prop.size.w, h: prop.size.h, solid: prop.solid };
  };
}

export interface PlaceContent {
  readonly def: PlaceDef;
  /** La carte, intérieurs fusionnés (`withInteriors`): une seule grille pour tout le moteur. */
  readonly map: MapDef;
  /** Les intérieurs tels qu'écrits, par ordre d'identifiant (le rendu y lit leur emprise). */
  readonly interiors: readonly InteriorDef[];
  /** Dans l'ordre des noms de fichiers (c'est aussi l'ordre du canal rapide). */
  readonly villagers: readonly VillagerDef[];
  readonly dialogues: readonly DialogueDef[];
  readonly shops: ById<ShopDef>;
  readonly quests: ById<QuestLineDef>;
  readonly scenes: ById<SceneDef>;
  /** Logements du lieu (`logements/<id>.json`). */
  readonly housings: ById<HousingDef>;
  /** Véhicules de voie du lieu (`vehicules/<id>.json`): la draisine. */
  readonly vehicles: ById<RailVehicleDef>;
  /** Courses de ces véhicules (`courses/<id>.json`): la course du portail. */
  readonly races: ById<RailRaceDef>;
  /** Jeux de café du lieu (`jeux/<id>.json`: les quilles) et leurs répliques (`jeux/repliques/`). */
  readonly games: ById<CafeGameDef>;
  readonly gameLines: ById<CafeLinesDef>;
  /** Services de restaurant du lieu (`services/<id>.json`) et types de clients (`clients/<id>.json`). */
  readonly services: ById<ServiceDef>;
  readonly clients: ById<ClientTypeDef>;
  /**
   * Commande de la semaine et courrier (`commande.json`, `commandes/`, `lettres/`), `null` si le
   * lieu n'a pas de guichet (`simulation/commandes/`).
   */
  readonly orders: OrderContent | null;
  /** Petites demandes d'habitants (`demandes.json`, `demandes/`), `null` sans règles (`simulation/demandes/`). */
  readonly requests: RequestContent | null;
  /** Foule d'ambiance (`foule.json`, ADR 0026), `null` sans foule: rien n'est dessiné ni calculé. */
  readonly crowd: CrowdDef | null;
  /** Emprises des meubles solides de la carte, que la foule contourne (vide sans foule). */
  readonly crowdSolids: readonly CrowdBox[];
}

/** Les règles du tirage d'un lieu et ses demandes, dans l'ordre des noms de fichiers. */
export interface RequestContent {
  readonly settings: RequestSettingsDef;
  readonly list: readonly RequestDef[];
}

/** Le guichet d'un lieu, ses tables de lignes et ses lettres. */
export interface OrderContent {
  readonly desk: OrderDeskDef;
  /** Dans l'ordre des noms de fichiers. */
  readonly tables: readonly OrderTableDef[];
  readonly letters: ById<LetterDef>;
}

/** Tout le contenu du jeu, lu et contrôlé. Il ne change jamais pendant une partie. */
export interface Content {
  readonly settings: Settings;
  readonly needs: NeedsFile;
  readonly bags: BagsFile;
  /** Catalogue des personnages (morphologies, peaux), et ses pièces par identifiant. */
  readonly catalogue: Catalogue;
  /** Conventions partagées par le générateur de pièces et l'assemblage. */
  readonly morphologies: Morphologies;
  readonly items: ById<ItemDef>;
  /** Meubles et éléments interactifs du décor. */
  readonly props: ById<PropDef>;
  readonly recipes: ById<RecipeDef>;
  /** Plans de fabrication (`simulation/fabrication/`). */
  readonly plans: ById<PlanDef>;
  readonly catches: ById<CatchDef>;
  /** Cultures du potager et ressources du monde (`schemas/recolte.ts`). */
  readonly crops: ById<CropDef>;
  readonly resources: ById<ResourceDef>;
  /** Espèces de la basse-cour (`schemas/elevage.ts`). */
  readonly species: ById<SpeciesDef>;
  /** Airs jouables à l'instrument (`schemas/air.ts`), par identifiant de leur fiche du carnet. */
  readonly airs: ById<PlayableAirDef>;
  /** Gestes d'activité (`schemas/geste.ts`): ce que fait le corps pendant une activité, et l'outil. */
  readonly gestures: ById<GestureDef>;
  /** Retour des gestes (`schemas/retour-geste.ts`): réaction de l'objet touché et particules, par clip. */
  readonly gestureFeedback: ById<GestureFeedbackDef>;
  readonly pieces: ById<PieceDef>;
  readonly places: ById<PlaceContent>;
  /** Calendrier, climats et événements des lieux (`charger-temps.ts`). */
  readonly time: TimeContent;
  /** Collections, insectes, sujets de photo, zones de terrain (`charger-temps.ts`). */
  readonly book: BookContent;
}

export class ContentError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`données invalides:\n- ${problems.join('\n- ')}`);
    this.name = 'ContentError';
  }
}

type Files = Readonly<Record<string, unknown>>;

function parse<TSchema extends v.GenericSchema>(
  schema: TSchema,
  files: Files,
  path: string,
  problems: string[],
): v.InferOutput<TSchema> | null {
  if (!(path in files)) {
    problems.push(`${path}: fichier absent`);
    return null;
  }
  const result = v.safeParse(schema, files[path]);
  if (result.success) return result.output;
  for (const issue of result.issues) {
    const at = v.getDotPath(issue) ?? '';
    problems.push(`${path}${at === '' ? '' : `, ${at}`}: ${issue.message}`);
  }
  return null;
}

/**
 * Tous les fichiers `<dossier>/<id>.json`, par identifiant. Le nom du fichier est l'identifiant:
 * c'est ce qui rend les doublons impossibles et les références faciles à suivre.
 */
function parseFolder<TSchema extends v.GenericSchema<unknown, { id: string }>>(
  schema: TSchema,
  files: Files,
  folder: string,
  problems: string[],
): Record<string, v.InferOutput<TSchema>> {
  const out = Object.create(null) as Record<string, v.InferOutput<TSchema>>;
  const prefix = `${folder}/`;
  for (const path of Object.keys(files).sort()) {
    if (!path.startsWith(prefix) || path.slice(prefix.length).includes('/')) continue;
    const parsed = parse(schema, files, path, problems);
    if (parsed === null) continue;
    const name = path.slice(prefix.length, -'.json'.length);
    if (parsed.id !== name)
      problems.push(`${path}: l'identifiant « ${parsed.id} » doit être le nom du fichier`);
    out[parsed.id] = parsed;
  }
  return out;
}

const PLACE_FILE = /^lieux\/([^/]+)\/lieu\.json$/;

/** Lit la table des fichiers (`DATA_FILES`) et lève `ContentError` avec tous les problèmes trouvés. */
export function loadContent(files: Files): Content {
  const problems: string[] = [];
  const settings = parse(SettingsSchema, files, 'commun/reglages.json', problems);
  const needs = parse(NeedsFileSchema, files, 'commun/besoins.json', problems);
  const bags = parse(BagsFileSchema, files, 'commun/sacs.json', problems);
  const catalogue = parse(CatalogueSchema, files, 'commun/personnages/catalogue.json', problems);
  const morphologies = parse(
    MorphologiesSchema,
    files,
    'commun/personnages/morphologies.json',
    problems,
  );
  const items = parseFolder(ItemSchema, files, 'commun/objets', problems);
  const props = parseFolder(PropSchema, files, 'commun/meubles', problems);
  const recipes = parseFolder(RecipeSchema, files, 'commun/recettes', problems);
  const plans = parseFolder(PlanSchema, files, 'commun/plans', problems);
  const catches = parseFolder(CatchSchema, files, 'commun/prises', problems);
  const crops = parseFolder(CropSchema, files, 'commun/cultures', problems);
  const resources = parseFolder(ResourceSchema, files, 'commun/ressources', problems);
  const species = parseFolder(SpeciesSchema, files, 'commun/especes', problems);
  const airs = parseFolder(PlayableAirSchema, files, 'commun/airs', problems);
  const gestures = parseFolder(GestureDefSchema, files, 'commun/gestes', problems);
  const gestureFeedback = parseFolder(
    GestureFeedbackSchema,
    files,
    'commun/gestes/retours',
    problems,
  );

  const places = Object.create(null) as Record<string, PlaceContent>;
  for (const path of Object.keys(files).sort()) {
    const folder = PLACE_FILE.exec(path)?.[1];
    if (folder === undefined) continue;
    const base = `lieux/${folder}`;
    const def = parse(PlaceSchema, files, path, problems);
    const map = parse(MapSchema, files, `${base}/carte.json`, problems);
    const villagers = Object.values(
      parseFolder(VillagerSchema, files, `${base}/habitants`, problems),
    );
    const dialogues = Object.values(
      parseFolder(DialogueSchema, files, `${base}/dialogues`, problems),
    );
    const shops = parseFolder(ShopSchema, files, `${base}/commerces`, problems);
    const quests = parseFolder(QuestLineSchema, files, `${base}/quetes`, problems);
    const interiors = Object.values(
      parseFolder(InteriorSchema, files, `${base}/interieurs`, problems),
    );
    const scenes = parseFolder(SceneSchema, files, `${base}/scenes`, problems);
    const housings = parseFolder(HousingSchema, files, `${base}/logements`, problems);
    const vehicles = parseFolder(RailVehicleSchema, files, `${base}/vehicules`, problems);
    const races = parseFolder(RailRaceSchema, files, `${base}/courses`, problems);
    const games = parseFolder(CafeGameSchema, files, `${base}/jeux`, problems);
    const gameLines = parseFolder(CafeLinesSchema, files, `${base}/jeux/repliques`, problems);
    const services = parseFolder(ServiceSchema, files, `${base}/services`, problems);
    const clients = parseFolder(ClientTypeSchema, files, `${base}/clients`, problems);
    const deskPath = `${base}/commande.json`;
    const desk = deskPath in files ? parse(OrderDeskSchema, files, deskPath, problems) : null;
    const tables = Object.values(
      parseFolder(OrderTableSchema, files, `${base}/commandes`, problems),
    );
    const letters = parseFolder(LetterSchema, files, `${base}/lettres`, problems);
    const requestsPath = `${base}/demandes.json`;
    const requestSettings =
      requestsPath in files ? parse(RequestSettingsSchema, files, requestsPath, problems) : null;
    const requestList = Object.values(
      parseFolder(RequestSchema, files, `${base}/demandes`, problems),
    );
    if (requestSettings === null && requestList.length > 0 && !(requestsPath in files))
      problems.push(`${base}: demandes sans règles de tirage (demandes.json)`);
    if (requestSettings !== null)
      for (const request of requestList)
        dialogues.push(requestDialogue(folder, request, requestSettings));
    if (desk === null && (tables.length > 0 || Object.keys(letters).length > 0))
      problems.push(`${base}: tables de commande ou lettres sans guichet (commande.json)`);
    const crowdPath = `${base}/foule.json`;
    const crowd = crowdPath in files ? parse(CrowdSchema, files, crowdPath, problems) : null;
    if (crowd !== null && map !== null && def === null)
      problems.push(...crowdProblems(crowdPath, map, crowd, crowdSolids(map, propSize(props))));
    if (def === null || map === null) continue;
    // Un point ou une porte d'intérieur qui porterait le nom d'un autre l'écraserait à la fusion.
    const seen = new Set([...Object.keys(map.points), ...Object.keys(map.doors ?? {})]);
    for (const room of interiors) {
      for (const id of [...Object.keys(room.points), ...Object.keys(room.doors ?? {})]) {
        if (seen.has(id))
          problems.push(`${base}/interieurs/${room.id}.json: « ${id} » déjà pris dans ce lieu`);
        seen.add(id);
      }
    }
    if (def.id !== folder)
      problems.push(
        `${path}: l'identifiant « ${def.id} » doit être le nom du dossier « ${folder} »`,
      );
    const placeMap = withInheritedPresence(
      withSillObjects(withInteriors(map, interiors), props, DOORS.prop, DOORS.width),
    );
    // Les meubles solides que la foule contourne, lus une fois (contrôle et passants).
    const solids = crowd === null ? [] : crowdSolids(placeMap, propSize(props));
    if (crowd !== null) problems.push(...crowdProblems(crowdPath, placeMap, crowd, solids));
    places[def.id] = {
      def,
      map: placeMap,
      interiors,
      villagers,
      dialogues,
      shops,
      quests,
      scenes,
      housings,
      vehicles,
      races,
      games,
      gameLines,
      services,
      clients,
      orders: desk === null ? null : { desk, tables, letters },
      requests: requestSettings === null ? null : { settings: requestSettings, list: requestList },
      crowd,
      crowdSolids: solids,
    };
  }

  const timeAndBook = loadTimeAndBook(files, problems);
  if (
    timeAndBook === null ||
    settings === null ||
    needs === null ||
    bags === null ||
    catalogue === null ||
    morphologies === null
  )
    throw new ContentError(problems);
  const pieces: Record<string, PieceDef> = Object.create(null) as Record<string, PieceDef>;
  for (const piece of catalogue.pieces) {
    if (piece.id in pieces)
      problems.push(`commun/personnages/catalogue.json: pièce « ${piece.id} » en double`);
    pieces[piece.id] = piece;
  }
  const content: Content = {
    settings,
    needs,
    bags,
    catalogue,
    morphologies,
    items,
    props,
    recipes,
    plans,
    catches,
    crops,
    resources,
    species,
    airs,
    gestures,
    gestureFeedback,
    pieces,
    places,
    ...timeAndBook,
  };
  problems.push(
    ...validateContent(content),
    ...validateTimeAndBook(content),
    ...validateGestures(content),
  );
  if (problems.length > 0) throw new ContentError(problems);
  return content;
}
