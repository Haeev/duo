/**
 * La page ouverte à la main se signale à la session (`outils/atelier/pages.ts`): ses opérations y
 * sont gardées à mesure, et la session ne s'endort pas tant que la page est là. À l'ouverture, elle
 * propose de reprendre ce qu'une page fermée a laissé. Aucun accès au navigateur ici: `main.ts` le donne.
 */
import type { SourceOperation } from './types';

/** Un signe au moins toutes les (ms), même sans rien changer. */
export const SIGNE_MS = 60_000;

interface AReprendre {
  readonly page: string;
  readonly operations: readonly SourceOperation[];
  readonly noms: string;
}

export interface VeilleOptions {
  /** Cette page, et celle qui était dans l'onglet avant un rechargement. */
  readonly page: string;
  readonly avant: string | null;
  /** Envoie à la session; `null`: la page n'est pas ouverte par elle (`pnpm dev`). Lève: elle est éteinte. */
  readonly envoyer: (corps: object) => Promise<unknown>;
  readonly operations: () => readonly SourceOperation[];
  readonly rejouer: (operations: readonly SourceOperation[]) => void;
  readonly demander: (question: string) => boolean;
  /** Le mot à lire dans le panneau, `null`: rien à dire. */
  readonly dire: (avis: string | null) => void;
  readonly maintenant: () => number;
}

export interface Veille {
  /** À appeler souvent: n'envoie que s'il y a du neuf, ou qu'un signe est dû. */
  battre(): Promise<void>;
  /** Le dernier mot de la page qui se ferme (`null`: rien à dire): la suivante reprend sans attendre. */
  adieu(): object | null;
}

export const SESSION_ETEINTE =
  'La session de l’Atelier ne répond plus. Ce que tu as posé avant est gardé: ouvre une nouvelle page par « pnpm atelier page », elle proposera de le reprendre.';

export function creerVeille(options: VeilleOptions): Veille {
  let ouverte = false;
  let seule = false;
  let occupee = false;
  let envoyees: readonly SourceOperation[] = [];
  let dernier = -Infinity;
  let reprises: string[] = [];
  let laissees: string[] = [];

  const demande = async (operations: readonly SourceOperation[] | null): Promise<unknown> => {
    const { page, avant } = options;
    const reponse = await options.envoyer({ page, avant, operations, reprises, laissees });
    if (reponse === null) return null;
    const { ok, erreur } = reponse as { ok?: unknown; erreur?: unknown };
    if (ok !== true) throw new Error(typeof erreur === 'string' ? erreur : 'réponse illisible');
    return reponse;
  };

  /** Faux: aucune session derrière cette page. */
  const ouvrir = async (): Promise<boolean> => {
    const reponse = (await demande(null)) as {
      aReprendre?: readonly AReprendre[];
      avis?: string | null;
    } | null;
    ouverte = true;
    if (reponse === null) {
      seule = true;
      return false;
    }
    if (typeof reponse.avis === 'string') options.dire(reponse.avis);
    const ici = options.operations();
    const aRejouer: SourceOperation[] = [];
    for (const { page, operations, noms } of reponse.aReprendre ?? [])
      if (
        options.demander(
          `Une page fermée a laissé ${String(operations.length)} opération(s) non enregistrée(s): ${noms}.\n\nOK: les reprendre ici. Annuler: les garder à part, dans un fichier.`,
        )
      ) {
        reprises.push(page);
        aRejouer.push(...operations);
      } else laissees.push(page);
    if (aRejouer.length > 0) options.rejouer([...aRejouer, ...ici]);
    return true;
  };

  return {
    adieu() {
      const { page, avant } = options;
      if (!ouverte || seule) return null;
      return { page, avant, operations: options.operations(), reprises, laissees, ferme: true };
    },
    async battre() {
      if (seule || occupee) return;
      occupee = true;
      try {
        if (!ouverte && !(await ouvrir())) return;
        const operations = options.operations();
        const neuf = operations !== envoyees || reprises.length + laissees.length > 0;
        const now = options.maintenant();
        if (!neuf && now - dernier < SIGNE_MS) return;
        dernier = now;
        const reponse = (await demande(operations)) as { avis?: string | null } | null;
        envoyees = operations;
        reprises = [];
        laissees = [];
        if (neuf) options.dire(reponse?.avis ?? null);
      } catch (error) {
        // Pas de réponse du tout: la session est éteinte. Sinon, c'est elle qui refuse, et dit pourquoi.
        options.dire(
          error instanceof TypeError || !(error instanceof Error) ? SESSION_ETEINTE : error.message,
        );
      } finally {
        occupee = false;
      }
    },
  };
}
