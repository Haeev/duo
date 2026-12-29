/**
 * Se croiser dans la rue: deux contrôles de la carte fabriquée. Un meuble plein laisse deux mètres
 * libres au trottoir où il est posé, et rien de plein ne se pose sur un passage piéton (refuge
 * compris). Réglages et exceptions, chacune avec sa raison, sont des données
 * (`donnees-src/pose/rues.json`).
 */
import type { PlanSource } from './schema.ts';

export interface ReglesRues {
  /** Cases libres d'affilée en travers d'un trottoir (m). */
  readonly libre: number;
  /** Bandes d'un passage piéton: leur largeur, et la chaussée la plus courte qui en porte (m). */
  readonly passage: { readonly largeur: number; readonly chaussee: number };
  /** Meubles admis malgré la règle, par lieu: identifiant, ou préfixe terminé par « - ». */
  readonly exceptions: { readonly trottoir: Exceptions; readonly passage: Exceptions };
}
export type Exceptions = ReadonlyMap<string, readonly string[]>;

export interface CarteDesRues {
  readonly largeur: number;
  readonly sols: readonly (string | undefined)[];
  /** Cases pleines sans meuble: murs, eau, lisières. */
  readonly plein: (x: number, y: number) => boolean;
  readonly aretes: readonly (readonly [number, number, number, number])[];
}

type Meuble = PlanSource['mobilier']['meubles'][number];
interface Pose {
  readonly meuble: Meuble;
  /** Cases que le jeu bloque: toutes celles que l'emprise touche. */
  readonly cases: readonly (readonly [number, number])[];
}

const EPSILON = 1e-6;
const PAS = 0.1;
/** Au-delà, ce n'est plus la largeur d'un trottoir (m). */
const PORTEE = 12;

const fr = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');
const cle = (x: number, y: number): string => `${String(x)};${String(y)}`;

function posesPleines(
  src: PlanSource,
  fiches: ReadonlyMap<string, { readonly w: number; readonly h: number; readonly solid: boolean }>,
): Pose[] {
  return src.mobilier.meubles.flatMap((meuble) => {
    const fiche = meuble.type === null ? undefined : fiches.get(meuble.type);
    if (fiche?.solid !== true) return [];
    const [w, h] = meuble.rotation % 2 === 1 ? [fiche.h, fiche.w] : [fiche.w, fiche.h];
    const cases: [number, number][] = [];
    for (let y = Math.floor(meuble.y - h / 2 + EPSILON); y < meuble.y + h / 2 - EPSILON; y++)
      for (let x = Math.floor(meuble.x - w / 2 + EPSILON); x < meuble.x + w / 2 - EPSILON; x++)
        cases.push([x, y]);
    return [{ meuble, cases }];
  });
}

/** Ce que l'on traverse à pied d'une arête: de la première à la dernière bordure, refuge compris. */
function passages(
  carte: CarteDesRues,
  sol: (x: number, y: number) => string | undefined,
  regles: ReglesRues['passage'],
): { readonly ax: number; readonly ay: number; readonly bx: number; readonly by: number }[] {
  const out: { ax: number; ay: number; bx: number; by: number }[] = [];
  const sous = (x: number, y: number): string | undefined => sol(Math.floor(x), Math.floor(y));
  const route = (x: number, y: number): boolean => sous(x, y) === 'route';
  for (const [ax, ay, bx, by] of carte.aretes) {
    const longueur = Math.hypot(bx - ax, by - ay);
    if (longueur === 0) continue;
    const n = Math.ceil(longueur / PAS);
    const sur = (k: number): boolean => route(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
    // Des bandes blanches vont d'un trottoir à l'autre: une route de campagne n'en a pas.
    if (sous(ax, ay) !== 'trottoir' || sous(bx, by) !== 'trottoir') continue;
    const alongX = Math.abs(bx - ax) >= Math.abs(by - ay);
    let premier: number | null = null;
    let dernier = 0;
    let debut: number | null = null;
    for (let k = 0; k <= n; k++) {
      if (sur(k)) {
        debut ??= k;
        continue;
      }
      if (debut === null) continue;
      const milieu = (debut + k) / 2 / n;
      const [mx, my] = [ax + (bx - ax) * milieu, ay + (by - ay) * milieu];
      const etendue = (dx: number, dy: number): number => {
        let d = 0;
        while (d < 40 && route(mx + dx * (d + PAS), my + dy * (d + PAS))) d += PAS;
        return d;
      };
      const large = etendue(1, 0) + etendue(-1, 0);
      const haut = etendue(0, 1) + etendue(0, -1);
      // Comme le rendu (`bords-de-ville.ts`): d'équerre à la rue, pas dans sa longueur.
      if (
        ((k - debut) / n) * longueur >= regles.chaussee &&
        (alongX ? large <= haut : haut <= large)
      ) {
        premier ??= debut;
        dernier = k;
      }
      debut = null;
    }
    if (premier === null) continue;
    const at = (k: number): [number, number] => [
      ax + ((bx - ax) * k) / n,
      ay + ((by - ay) * k) / n,
    ];
    const [[x0, y0], [x1, y1]] = [at(premier), at(dernier)];
    const demi = regles.largeur / 2;
    out.push(
      alongX
        ? {
            ax: Math.min(x0, x1),
            bx: Math.max(x0, x1),
            ay: (y0 + y1) / 2 - demi,
            by: (y0 + y1) / 2 + demi,
          }
        : {
            ax: (x0 + x1) / 2 - demi,
            bx: (x0 + x1) / 2 + demi,
            ay: Math.min(y0, y1),
            by: Math.max(y0, y1),
          },
    );
  }
  return out;
}

/** La plus longue suite de cases libres. */
function plusLongue(ligne: readonly boolean[]): number {
  let suite = 0;
  let mieux = 0;
  for (const libre of ligne) {
    suite = libre ? suite + 1 : 0;
    mieux = Math.max(mieux, suite);
  }
  return mieux;
}

export function fautesRues(
  lieu: string,
  src: PlanSource,
  fiches: ReadonlyMap<string, { readonly w: number; readonly h: number; readonly solid: boolean }>,
  carte: CarteDesRues,
  regles: ReglesRues,
): string[] {
  const fautes: string[] = [];
  const sol = (x: number, y: number): string | undefined =>
    x < 0 || x >= carte.largeur ? undefined : carte.sols[y * carte.largeur + x];
  const admis = (table: Exceptions, id: string): boolean =>
    (table.get(lieu) ?? []).some((e) => e === id || (e.endsWith('-') && id.startsWith(e)));
  const poses = posesPleines(src, fiches);

  const bandes = passages(carte, sol, regles.passage);
  for (const { meuble, cases } of poses) {
    const { id, x, y } = meuble;
    if (
      !admis(regles.exceptions.passage, id) &&
      cases.some(([cx, cy]) =>
        bandes.some(
          (b) =>
            cx + 1 > b.ax + EPSILON &&
            cx < b.bx - EPSILON &&
            cy + 1 > b.ay + EPSILON &&
            cy < b.by - EPSILON,
        ),
      )
    )
      fautes.push(
        `dehors/mobilier.json: « ${id} » (${fr(x)}; ${fr(y)}) est plein et posé sur un passage piéton`,
      );
  }

  // Ce qui prend une case, et quand: deux meubles de moments différents ne se gênent pas.
  const pris = new Map<string, (string | undefined)[]>();
  for (const { meuble, cases } of poses)
    for (const [x, y] of cases) {
      const k = cle(x, y);
      pris.set(k, [...(pris.get(k) ?? []), meuble.quand]);
    }
  for (const { meuble, cases } of poses) {
    if (admis(regles.exceptions.trottoir, meuble.id)) continue;
    const marchable = (x: number, y: number): boolean => {
      const s = sol(x, y);
      return s !== undefined && s !== 'route' && !carte.plein(x, y);
    };
    const libre = (x: number, y: number): boolean =>
      !(pris.get(cle(x, y)) ?? []).some(
        (q) => q === undefined || meuble.quand === undefined || q === meuble.quand,
      );
    let pire: number | null = null;
    for (const [cx, cy] of cases) {
      if (sol(cx, cy) !== 'trottoir') continue;
      const ligne = (dx: number, dy: number): boolean[] => {
        const out = [libre(cx, cy)];
        for (let d = 1; d < PORTEE && marchable(cx + dx * d, cy + dy * d); d++)
          out.push(libre(cx + dx * d, cy + dy * d));
        for (let d = 1; d < PORTEE && marchable(cx - dx * d, cy - dy * d); d++)
          out.unshift(libre(cx - dx * d, cy - dy * d));
        return out;
      };
      const [horizontale, verticale] = [ligne(1, 0), ligne(0, 1)];
      const [court, long] =
        horizontale.length <= verticale.length
          ? [horizontale, verticale]
          : [verticale, horizontale];
      // Un îlot à peu près carré se passe d'un côté ou de l'autre; un trottoir, seulement en travers.
      const sens = long.length > 2 * court.length ? [court] : [court, long];
      const mieux = Math.max(...sens.map(plusLongue));
      if (mieux < regles.libre) pire = Math.min(pire ?? mieux, mieux);
    }
    if (pire !== null)
      fautes.push(
        `dehors/mobilier.json: « ${meuble.id} » (${fr(meuble.x)}; ${fr(meuble.y)}) ne laisse que ${String(pire)} m d'affilée sur son trottoir (il en faut ${String(regles.libre)} pour se croiser)`,
      );
  }
  // Une exception dont plus aucun meuble ne porte le nom ne protège rien: elle s'enlève.
  for (const table of [regles.exceptions.trottoir, regles.exceptions.passage])
    for (const e of table.get(lieu) ?? [])
      if (!src.mobilier.meubles.some((m) => m.id === e || (e.endsWith('-') && m.id.startsWith(e))))
        fautes.push(`donnees-src/pose/rues.json: exception « ${e} » sans meuble à ${lieu}`);
  return fautes;
}
