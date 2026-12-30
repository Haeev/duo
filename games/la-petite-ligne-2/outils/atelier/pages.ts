/**
 * Les pages de l'Atelier ouvertes à la main (`pnpm atelier page`). Leurs opérations ne vivaient que
 * dans l'onglet: chaque page les envoie ici à mesure, avec un signe de vie, et elles sont gardées à
 * part (`en-attente.page.json`). Une page qui s'ouvre se voit proposer celles qu'une page fermée, ou
 * une session éteinte, a laissées.
 */
import type { SourceOperation } from '../../src/atelier/types';
import {
  alerteDeBranche,
  type EnAttente,
  fichierDesPages,
  garderPages,
  garderTombees,
  lireOperations,
  lirePages,
  nommer,
  type Pages,
  suivre,
} from './attente.ts';

/** Sans signe pendant ce temps (ms), une page est fermée: ses opérations sont à reprendre. */
const FERMEE_MS = 150_000;

/** Ce qu'une page envoie: qui elle est, et ce qu'elle a en attente. */
export interface Signe {
  readonly page: string;
  /** La page d'avant dans le même onglet: elle vient d'être rechargée. */
  readonly avant: string | null;
  /** `null`: elle vient de s'ouvrir et demande ce qui est à reprendre. */
  readonly operations: readonly SourceOperation[] | null;
  /** Pages dont elle a repris les opérations, et celles qu'elle laisse. */
  readonly reprises: readonly string[];
  readonly laissees: readonly string[];
  /** Son dernier signe: elle se ferme. */
  readonly ferme?: boolean;
}

export interface AReprendre {
  readonly page: string;
  readonly operations: readonly SourceOperation[];
  readonly noms: string;
}

export interface Reponse {
  readonly aReprendre: readonly AReprendre[];
  /** À dire dans le panneau: opérations d'une autre branche, mémoire impossible. */
  readonly avis: string | null;
}

const estObjet = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const textes = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];

export function lireSigne(recu: unknown): Signe {
  if (!estObjet(recu) || typeof recu.page !== 'string' || recu.page === '')
    throw new Error('signe de page illisible');
  return {
    page: recu.page,
    avant: typeof recu.avant === 'string' ? recu.avant : null,
    operations: recu.operations === null ? null : lireOperations(recu.operations),
    reprises: textes(recu.reprises),
    laissees: textes(recu.laissees),
    ferme: recu.ferme === true,
  };
}

export class PagesAMain {
  private pages: Pages = {};
  /** `false`: le fichier d'avant n'a pas encore pu être lu, rien ne s'écrit par-dessus. */
  private lu = false;
  private readonly vues = new Map<string, number>();
  private readonly prevenues = new Map<string, string>();
  private readonly file: string | null;
  private readonly memoire: string | null;
  private readonly branche: () => string;
  private readonly maintenant: () => number;
  private readonly existe: (branche: string) => boolean;
  /** `existe`: une branche effacée, ou le commit d'un arbre détaché, ne reviendra pas. */
  constructor(
    memoire: string | null,
    branche: () => string,
    maintenant: () => number = () => Date.now(),
    existe: (branche: string) => boolean = () => true,
  ) {
    this.memoire = memoire;
    this.file = memoire === null ? null : fichierDesPages(memoire);
    this.branche = branche;
    this.maintenant = maintenant;
    this.existe = existe;
  }

  /** Faite sur une autre branche, qui existe encore: elle l'attend. */
  private attend({ branche }: EnAttente, ici: string): boolean {
    return branche !== null && branche !== ici && this.existe(branche);
  }

  private charger(): string | null {
    if (this.lu || this.file === null) return null;
    const { lu, illisible, refus } = lirePages(this.file);
    if (refus !== null)
      return `les opérations gardées des pages ne se lisent pas (${refus}): rien n'est écrit par-dessus, celles d'ici ne sont pas gardées`;
    this.lu = true;
    this.pages = { ...lu, ...this.pages };
    return illisible === null
      ? null
      : `opérations gardées des pages illisibles, mises de côté dans ${illisible}`;
  }

  private garder(): string | null {
    if (this.file === null || !this.lu) return null;
    try {
      garderPages(this.file, this.pages);
      return null;
    } catch (error) {
      return `les opérations de cette page n'ont pas pu être gardées (${error instanceof Error ? error.message : String(error)}): enregistre avant de la fermer`;
    }
  }

  private oublier(page: string): void {
    this.pages = Object.fromEntries(Object.entries(this.pages).filter(([id]) => id !== page));
  }

  signe({ page, avant, operations, reprises, laissees, ferme }: Signe): Reponse {
    const avis: string[] = [];
    const dire = (mot: string | null): void => {
      if (mot !== null) avis.push(mot);
    };
    dire(this.charger());
    const ici = this.branche();
    if (ferme === true) this.vues.delete(page);
    else this.vues.set(page, this.maintenant());
    if (operations !== null) {
      // D'une page à plusieurs branches, seules celles d'ici ont été proposées: les autres attendent.
      const restent = new Map<string, EnAttente[]>();
      const rendre = (id: string): EnAttente[] => {
        const toutes = this.pages[id]?.file ?? [];
        restent.set(
          id,
          toutes.filter((item) => this.attend(item, ici)),
        );
        return toutes.filter((item) => !this.attend(item, ici));
      };
      const heritees = reprises.flatMap((id) => rendre(id).map((item) => ({ id, item })));
      const laisses = laissees.flatMap((id) => rendre(id).map((item) => ({ id, item })));
      const connues = [...heritees.map(({ item }) => item), ...(this.pages[page]?.file ?? [])];
      const file = suivre(connues, operations, ici);
      // Reprises, mais tombées dans la page: gardées à part, comme celles de la session.
      const perdues = [
        ...heritees
          .filter(({ item }) => !file.includes(item))
          .map((perdue) => ({ ...perdue, why: 'ne tient plus sur les données relues' })),
        ...laisses.map((perdue) => ({ ...perdue, why: 'laissée de côté' })),
      ];
      if (perdues.length > 0 && this.memoire !== null) {
        const garde = garderTombees(
          this.memoire,
          perdues.map(({ item, why }) => ({ ...item, why })),
        );
        if ('fichier' in garde)
          dire(
            `${String(perdues.length)} opération(s) gardée(s) à part, entières, dans ${garde.fichier}`,
          );
        else {
          // Pas à l'abri ailleurs: elles restent ici, et la page suivante les proposera encore.
          for (const { id, item } of perdues) restent.set(id, [...(restent.get(id) ?? []), item]);
          dire(
            `pas pu garder à part ${nommer(perdues.map(({ item }) => item.op))} (${garde.echec}): elles restent en attente, la prochaine page les proposera`,
          );
        }
      }
      const change =
        restent.size > 0 || JSON.stringify(file) !== JSON.stringify(this.pages[page]?.file ?? []);
      for (const [id, reste] of restent) {
        const quand = this.pages[id]?.quand;
        this.oublier(id);
        if (reste.length > 0 && quand !== undefined)
          this.pages = { ...this.pages, [id]: { quand, file: reste } };
      }
      this.oublier(page);
      if (file.length > 0)
        this.pages = {
          ...this.pages,
          [page]: { quand: new Date(this.maintenant()).toISOString(), file },
        };
      if (change) dire(this.garder());
      dire(alerteDeBranche(file, ici));
      return { aReprendre: [], avis: avis.join('; ') || null };
    }
    const fermees = Object.entries(this.pages).filter(
      ([id]) =>
        id !== page &&
        (id === avant || this.maintenant() - (this.vues.get(id) ?? -Infinity) > FERMEE_MS),
    );
    for (const [, { file }] of fermees) {
      const loin = file.filter((item) => this.attend(item, ici));
      if (loin.length > 0)
        dire(
          `${String(loin.length)} opération(s) d'une page fermée attendent la branche ${[...new Set(loin.map((x) => x.branche))].join(', ')}: ${nommer(loin.map(({ op }) => op))}`,
        );
    }
    return {
      aReprendre: fermees.flatMap(([id, { file }]) => {
        const ops = file.filter((item) => !this.attend(item, ici)).map(({ op }) => op);
        return ops.length === 0 ? [] : [{ page: id, operations: ops, noms: nommer(ops) }];
      }),
      avis: avis.join('; ') || null,
    };
  }

  /**
   * Avant d'enregistrer ce qu'envoie une page: lève une fois si des opérations viennent d'une autre
   * branche (l'arbre a changé sous la page).
   */
  avantDEnregistrer(page: string, operations: readonly SourceOperation[]): void {
    const ici = this.branche();
    const note = alerteDeBranche(suivre(this.pages[page]?.file ?? [], operations, ici), ici);
    if (note === null || this.prevenues.get(page) === note) return;
    this.prevenues.set(page, note);
    throw new Error(`${note}. Rien n'est écrit: « Enregistrer » encore une fois pour les écrire`);
  }

  /** Enregistrées: plus rien à garder pour cette page. */
  enregistree(page: string): string | null {
    this.oublier(page);
    return this.garder();
  }
}
