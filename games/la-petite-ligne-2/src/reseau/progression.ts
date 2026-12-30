/**
 * Progression envoyée par différences et par morceaux (lot L1), sur le canal fiable 8. Une
 * révision est soit complète (`base: -1`, au départ, à la reprise et au filet de sécurité), soit
 * une différence par rapport à la révision précédente. Chaque révision se découpe en morceaux
 * d'environ `partBytes`: aucune ne déborde, quel que soit le contenu.
 *
 * La méthode est celle de l'état du lieu (`par-cles.ts`): elle ne connaît aucun champ. Tout champ
 * de `ProgressSchema` part donc sans rien coder ici, un dictionnaire clé par clé. L'ancienne
 * liste de champs écrite à la main avait oublié `album` (le carnet des collections ne partait
 * jamais chez l'invité, 2026-11-11).
 *
 * Un objet à champs fixes (`album`: `f` et `h`) s'aplatit en chemins (`album.f`, `album.h`), lus
 * dans le schéma: sans cela, une prise de plus renverrait tout l'album.
 *
 * Dans une suite, les étapes franchies et les mains partent par leur rang dans la fiche. L'invité
 * garde la forme reçue et ne la déplie qu'une fois les fiches des lieux ouverts chargées.
 */
import * as v from 'valibot';
import type { Content } from '../donnees/charger';
import { IdSchema, IntSchema } from '../donnees/schemas/communs';
import {
  ProgressSchema,
  QuestSchema,
  WorkKeySchema,
  type ProgressState,
} from '../etat/progression';
import {
  createKeyedAssembler,
  KeyedPartSchema,
  keyedParts,
  type KeyedAssembler,
  type KeyedPart,
} from './par-cles';

export const PROGRESS_PART_CHANNEL = 8;
export const PROGRESS_PART_BUDGET_BYTES = 16_384;

export const ProgressPartSchema = KeyedPartSchema;
export type ProgressPart = KeyedPart;

/** Cible des révisions de la progression (un seul document, contrairement aux lieux). */
export const PROGRESS_TARGET = 'progression';

type Doc = Record<string, unknown>;

/** Sous-champs d'un objet à champs fixes; `null`: valeur transmise telle quelle. */
interface Shape {
  readonly [field: string]: Shape | null;
}

function isDict(value: unknown): value is Doc {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** La forme d'un schéma Valibot: ses champs s'il est un objet à champs fixes, sinon `null`. */
function shapeOf(schema: unknown): Shape | null {
  let node = schema;
  // Facultatif ou annulable: la forme est celle du schéma enveloppé.
  while (isDict(node) && isDict(node.wrapped)) node = node.wrapped;
  if (!isDict(node) || (node.type !== 'strict_object' && node.type !== 'object')) return null;
  if (!isDict(node.entries)) return null;
  const shape: Record<string, Shape | null> = {};
  for (const [field, sub] of Object.entries(node.entries)) shape[field] = shapeOf(sub);
  return shape;
}

type Quest = ProgressState['quests'][string];
type Hands = NonNullable<Quest['work']>[string];

const RankSchema = v.pipe(IntSchema, v.minValue(0));
/** Une suite qui voyage: ce que la fiche connaît par son rang, le reste par son nom. */
const QuestWireSchema = v.strictObject({
  ...QuestSchema.entries,
  passed: v.exactOptional(v.array(v.union([RankSchema, IdSchema]))),
  work: v.exactOptional(
    v.union([
      // Une étape: son rang et ses mains en un nombre. Un plat, une étape sans fiche: clé et mains.
      v.array(
        v.union([
          RankSchema,
          v.strictTuple([WorkKeySchema, QuestSchema.entries.work.wrapped.value]),
        ]),
      ),
      QuestSchema.entries.work.wrapped,
    ]),
  ),
});
type QuestWire = v.InferOutput<typeof QuestWireSchema>;
const ProgressWireSchema = v.strictObject({
  ...ProgressSchema.entries,
  quests: v.record(IdSchema, QuestWireSchema),
});
type ProgressWire = v.InferOutput<typeof ProgressWireSchema>;

/** Les mains d'une étape, en un chiffre: l'ordre dit qui a fini en dernier. */
const HANDS: readonly Hands[] = [[0], [1], [0, 1], [1, 0]];

/**
 * Les étapes d'une suite dans l'ordre de sa fiche, cherchée dans les lieux ouverts de cette même
 * progression: l'invité ne montre rien avant d'avoir chargé leurs fiches (`invite.ts`), et les deux
 * machines ont les mêmes. `null`: pas de fiche ici.
 */
function stepsOf(content: Content, opened: readonly string[], quest: string): string[] | null {
  for (const place of opened) {
    const line = content.places[place]?.quests[quest];
    if (line !== undefined) return line.chapters.flatMap((c) => c.steps.map((s) => s.id));
  }
  return null;
}

function packQuest(quest: Quest, steps: readonly string[]): QuestWire {
  const { passed, work, ...rest } = quest;
  const rankOf = (step: string): number => steps.indexOf(step);
  return {
    ...rest,
    ...(passed === undefined
      ? {}
      : { passed: passed.map((step) => (rankOf(step) < 0 ? step : rankOf(step))) }),
    ...(work === undefined
      ? {}
      : {
          work: Object.entries(work).map(([key, hands]): number | [string, Hands] => {
            const code = HANDS.findIndex((h) => h.join() === hands.join());
            return code < 0 || rankOf(key) < 0 ? [key, hands] : rankOf(key) * HANDS.length + code;
          }),
        }),
  };
}

/** L'inverse; `null`: un rang que ces fiches n'ont pas (lieu pas encore chargé). */
function unpackQuest(wire: QuestWire, steps: readonly string[] | null): Quest | null {
  const { passed, work, ...rest } = wire;
  const quest: Quest = { ...rest };
  if (passed !== undefined) {
    quest.passed = [];
    for (const one of passed) {
      const step = typeof one === 'number' ? steps?.[one] : one;
      if (step === undefined) return null;
      quest.passed.push(step);
    }
  }
  if (work !== undefined && !Array.isArray(work)) quest.work = work;
  else if (work !== undefined) {
    quest.work = {};
    for (const one of work) {
      const [key, hands] =
        typeof one === 'number'
          ? [steps?.[Math.floor(one / HANDS.length)], HANDS[one % HANDS.length]]
          : one;
      if (key === undefined || hands === undefined) return null;
      quest.work[key] = [...hands];
    }
  }
  return quest;
}

/** La progression reçue, dépliée; `null` tant qu'une fiche manque. */
function unpackProgress(wire: ProgressWire, content: Content | undefined): ProgressState | null {
  const quests: ProgressState['quests'] = {};
  for (const [id, one] of Object.entries(wire.quests)) {
    const quest = unpackQuest(one, content ? stepsOf(content, wire.opened, id) : null);
    if (quest === null) return null;
    quests[id] = quest;
  }
  return { ...wire, quests };
}

const PROGRESS_SHAPE: Shape = shapeOf(ProgressSchema) ?? {};

function flatten(value: Doc, shape: Shape, prefix: string, out: Doc): void {
  for (const [field, item] of Object.entries(value)) {
    if (item === undefined) continue;
    const path = prefix + field;
    const sub = shape[field] ?? null;
    if (sub !== null && isDict(item)) {
      // L'objet vide marque sa présence; ses champs suivent, un chemin chacun.
      out[path] = {};
      flatten(item, sub, `${path}.`, out);
    } else out[path] = item;
  }
}

function unflatten(doc: Doc, shape: Shape, prefix: string, used: Set<string>): Doc {
  const out: Doc = {};
  for (const [field, sub] of Object.entries(shape)) {
    const path = prefix + field;
    const item = doc[path];
    if (item === undefined) continue;
    used.add(path);
    out[field] = sub !== null && isDict(item) ? unflatten(doc, sub, `${path}.`, used) : item;
  }
  return out;
}

/**
 * La progression telle qu'elle part: un champ par chemin, sans copie des valeurs. Sans contenu, ou
 * pour une suite d'un lieu pas chargé, les étapes gardent leurs noms.
 */
export function progressDoc(progress: ProgressState, content?: Content): Doc {
  const out: Doc = {};
  flatten(progress, PROGRESS_SHAPE, '', out);
  if (content !== undefined)
    out.quests = Object.fromEntries(
      Object.entries(progress.quests).map(([id, quest]) => {
        const steps = stepsOf(content, progress.opened, id);
        return [id, steps === null ? quest : packQuest(quest, steps)];
      }),
    );
  return out;
}

function progressOfDoc(doc: Doc): Doc {
  const used = new Set<string>();
  const out = unflatten(doc, PROGRESS_SHAPE, '', used);
  // Un chemin inconnu reste en place: le schéma strict le refuse, plutôt que de l'ignorer.
  for (const [path, item] of Object.entries(doc)) if (!used.has(path)) out[path] = item;
  return out;
}

/** Copie profonde par JSON, validée. */
export function cloneProgress(progress: ProgressState): ProgressState {
  return v.parse(ProgressSchema, JSON.parse(JSON.stringify(progress)));
}

/**
 * Les morceaux d'une révision. `previous` `null`: révision complète. Une différence plus lourde
 * que la moitié de la progression part en complète (plus simple à rattraper, pas plus lourde).
 */
export function progressParts(
  previous: ProgressState | null,
  current: ProgressState,
  rev: number,
  baseRev: number,
  tick: number,
  partBytes: number,
  content?: Content,
): ProgressPart[] {
  return keyedParts(
    previous === null ? null : progressDoc(previous, content),
    progressDoc(current, content),
    { target: PROGRESS_TARGET, rev, baseRev, tick },
    partBytes,
  ).parts;
}

/** Côté invité: assemble les révisions dans l'ordre; une révision orpheline attend la prochaine complète. */
export interface ProgressAssembler {
  /**
   * Renvoie la progression quand une révision vient d'être complétée et validée, sinon `null`; `null`
   * aussi tant qu'une fiche de ses lieux manque (`current` la rendra une fois chargée).
   */
  receive(part: ProgressPart): ProgressState | null;
  current(): ProgressState | null;
  /** Les lieux ouverts de la dernière révision reçue: ceux dont `current` a besoin. `null`: aucune. */
  opened(): readonly string[] | null;
}

export function createProgressAssembler(content?: Content): ProgressAssembler {
  let wire: ProgressWire | null = null;
  let checked: ProgressWire | null = null;
  /** `wire` dépliée; refaite à chaque révision. */
  let published: ProgressState | null = null;
  // L'assembleur garde le document à plat (les différences s'y appliquent) et ne retient une
  // révision que si la progression qu'elle donne passe le schéma entier; le contrôle met de côté
  // la progression validée pour ne pas la valider deux fois.
  const keyed: KeyedAssembler<Doc> = createKeyedAssembler(
    v.pipe(
      v.record(v.string(), v.unknown()),
      v.check((doc) => {
        const parsed = v.safeParse(ProgressWireSchema, progressOfDoc(doc));
        checked = parsed.success ? parsed.output : null;
        return parsed.success;
      }),
    ),
  );
  const current = (): ProgressState | null => {
    if (published === null && wire !== null) published = unpackProgress(wire, content);
    return published;
  };
  return {
    receive(part) {
      const done = keyed.receive(part);
      const next = checked;
      checked = null;
      if (done === null || next === null) return null;
      wire = next;
      published = null;
      return current();
    },
    current,
    opened() {
      return wire?.opened ?? null;
    },
  };
}
