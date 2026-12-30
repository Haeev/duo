/**
 * Le plan de circulation lu par le simulateur: les files de `tours.json` (écrit par
 * `dessiner_circulation.py`) rééchantillonnées à pas constant, et leurs « blocs », ce qu'une voiture
 * réserve d'un coup: zones et passages trop proches pour s'arrêter entre les deux.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';

const Nombre = v.pipe(v.number(), v.finite());
const PlanSchema = v.object({
  /** Véhicules immobiles d'aujourd'hui que le plan retire quand ceux-ci rouleront. */
  aLever: v.array(v.string()),
  tours: v.array(
    v.object({
      id: v.string(),
      nom: v.string(),
      voitures: Nombre,
      longueur: Nombre,
      largeur: Nombre,
      allure: Nombre,
      tour: Nombre,
      file: v.array(v.tuple([Nombre, Nombre, Nombre])),
      arrets: v.array(v.object({ a: Nombre, pause: Nombre, retrait: Nombre, lieu: v.string() })),
      repos: v.array(v.object({ a: Nombre, retrait: Nombre })),
      heures: v.array(v.tuple([Nombre, Nombre])),
    }),
  ),
  zones: v.array(
    v.object({ id: v.string(), rect: v.tuple([Nombre, Nombre, Nombre, Nombre]), lieu: v.string() }),
  ),
});
export type PlanDesTours = v.InferOutput<typeof PlanSchema>;

/** Pas de la file (m). */
export const PAS = 0.25;

export interface Morceau {
  readonly de: number;
  readonly a: number;
}

/** Un passage de piétons sur une file: son groupe (partagé par les tours qui le coupent). */
export interface Passage extends Morceau {
  readonly groupe: number;
}

export interface Bloc extends Morceau {
  readonly zones: readonly { readonly id: number; readonly a: number }[];
  readonly passages: readonly Passage[];
}

export interface Tour {
  readonly id: string;
  readonly nom: string;
  readonly voitures: number;
  readonly longueur: number;
  readonly largeur: number;
  readonly allure: number;
  readonly tour: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly arrets: PlanDesTours['tours'][number]['arrets'];
  readonly repos: PlanDesTours['tours'][number]['repos'];
  readonly heures: readonly (readonly [number, number])[];
  blocs: Bloc[];
}

export function lirePlanDesTours(): PlanDesTours {
  const fichier = fileURLToPath(new URL('tours.json', import.meta.url));
  return v.parse(PlanSchema, JSON.parse(readFileSync(fichier, 'utf8')));
}

export function preparer(plan: PlanDesTours): Tour[] {
  return plan.tours.map((t) => {
    const n = Math.round(t.tour / PAS);
    const x = new Float64Array(n);
    const y = new Float64Array(n);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const s = (i * t.tour) / n;
      while (k + 1 < t.file.length && (t.file[k + 1]?.[2] ?? Infinity) <= s) k++;
      const [ax, ay, da] = t.file[k] ?? [0, 0, 0];
      const [bx, by, db] = t.file[k + 1] ?? [t.file[0]?.[0] ?? 0, t.file[0]?.[1] ?? 0, t.tour];
      const f = db > da ? (s - da) / (db - da) : 0;
      x[i] = ax + (bx - ax) * f;
      y[i] = ay + (by - ay) * f;
    }
    return { ...t, x, y, blocs: [] };
  });
}

export const boucle = (s: number, tour: number): number => ((s % tour) + tour) % tour;

/** Le point de la file à `s` mètres du départ. */
export function pointDe(t: Tour, s: number, sortie: { x: number; y: number }): void {
  const n = t.x.length;
  const u = (boucle(s, t.tour) / t.tour) * n;
  const i = Math.floor(u) % n;
  const j = (i + 1) % n;
  const f = u - Math.floor(u);
  sortie.x = (t.x[i] ?? 0) * (1 - f) + (t.x[j] ?? 0) * f;
  sortie.y = (t.y[i] ?? 0) * (1 - f) + (t.y[j] ?? 0) * f;
}

/** Les morceaux de la file dans un rectangle. */
export function morceauxDans(
  t: Tour,
  [rx, ry, rw, rh]: readonly [number, number, number, number],
): Morceau[] {
  return morceaux(t, (x, y) => x >= rx && x <= rx + rw && y >= ry && y <= ry + rh, 1);
}

/** Les morceaux de la file où `oui`, joints quand `trou` mètres au plus les séparent. */
export function morceaux(
  t: Tour,
  oui: (x: number, y: number, i: number) => boolean,
  trou: number,
): Morceau[] {
  const pas = t.tour / t.x.length;
  const out: { de: number; a: number }[] = [];
  t.x.forEach((x, i) => {
    if (!oui(x, t.y[i] ?? 0, i)) return;
    const dernier = out[out.length - 1];
    const s = i * pas;
    if (dernier !== undefined && s - dernier.a <= trou + pas) dernier.a = s;
    else out.push({ de: s, a: s });
  });
  const [premier] = out;
  const dernier = out[out.length - 1];
  // À cheval sur le départ du tour: un seul morceau, qui commence avant.
  if (out.length > 1 && premier !== undefined && dernier !== undefined)
    if (premier.de + t.tour - dernier.a <= trou + pas) {
      premier.de = dernier.de - t.tour;
      out.pop();
    }
  return out;
}

/** Regroupe zones et passages trop proches pour qu'une voiture s'arrête entre eux. */
export function lierBlocs(
  t: Pick<Tour, 'longueur' | 'tour'>,
  zones: readonly (Morceau & { id: number })[],
  passages: readonly Passage[],
): Bloc[] {
  const tout = [
    ...zones.map((z) => ({ de: z.de, a: z.a, zone: z.id, passage: undefined })),
    ...passages.map((p) => ({ de: p.de, a: p.a, zone: undefined, passage: p })),
  ].sort((a, b) => a.de - b.de);
  const place = t.longueur + 2;
  const blocs: {
    de: number;
    a: number;
    zones: { id: number; a: number }[];
    passages: Passage[];
  }[] = [];
  for (const m of tout) {
    let bloc = blocs[blocs.length - 1];
    if (bloc === undefined || m.de - bloc.a >= place) {
      bloc = { de: m.de, a: m.a, zones: [], passages: [] };
      blocs.push(bloc);
    }
    bloc.a = Math.max(bloc.a, m.a);
    if (m.zone !== undefined) bloc.zones.push({ id: m.zone, a: m.a });
    if (m.passage !== undefined) bloc.passages.push(m.passage);
  }
  // Le tour est une boucle: le dernier et le premier se touchent aussi. Séparés, une voiture s'arrête
  // entre eux, l'arrière sur l'un, et attend l'autre sans jamais rendre le sien.
  const [premier] = blocs;
  const dernier = blocs[blocs.length - 1];
  if (premier !== undefined && dernier !== undefined && premier !== dernier)
    if (premier.de + t.tour - dernier.a < place) {
      premier.de = dernier.de - t.tour;
      premier.zones.unshift(...dernier.zones.map((z) => ({ id: z.id, a: z.a - t.tour })));
      premier.passages.unshift(
        ...dernier.passages.map((p) => ({ ...p, de: p.de - t.tour, a: p.a - t.tour })),
      );
      blocs.pop();
    }
  return blocs;
}
