/**
 * Analyse statique des quêtes d'un lieu (outil E1 de l'Atelier): ce qui bloque l'histoire sans
 * jouer. Pur (sans DOM ni disque): le contenu chargé par le jeu et les réglages en entrée, le
 * relevé en sortie. Lecture des fichiers sous Node: `donnees.ts`; commande: `outils/analyser.ts`.
 */
import type { Content } from '../../src/donnees/charger.ts';
import { Acces } from './acces.ts';
import { tram } from '../../src/simulation/tramway/porte.ts';
import { Chronologie, JAMAIS, cleEtape, type Jour } from './chronologie.ts';
import { controler, type Constat } from './controles.ts';
import type { Reglages } from './regles.ts';

export type { Constat } from './controles.ts';

/** Au plus tôt, une suite du lieu: ouverte, finie, au vrai calendrier et saisons favorables. */
export interface JoursSuite {
  readonly id: string;
  readonly titre: string;
  readonly kind: string;
  readonly ouverte: Jour;
  readonly finie: Jour;
  readonly finieAveugle: Jour;
  readonly etapes: number;
}

export interface Releve {
  readonly lieu: string;
  readonly quete: string | null;
  readonly constats: readonly Constat[];
  readonly suites: readonly JoursSuite[];
  /** Jour d'arrivée dans le lieu (au plus tôt). */
  readonly arrivee: Jour;
  readonly horizon: number;
  /** Faits lus que l'analyse suppose vrais (écrits par le moteur hors des données, ou non datés). */
  readonly supposes: number;
  readonly nonDates: readonly string[];
  readonly passes: number;
  readonly reglages: Reglages;
  readonly ms: number;
}

export class ErreurAnalyse extends Error {
  override name = 'ErreurAnalyse';
}

export function analyserQuetes(
  content: Content,
  lieu: string,
  quete: string | null,
  reglages: Reglages,
): Releve {
  const debut = performance.now();
  const place = content.places[lieu];
  if (place === undefined)
    throw new ErreurAnalyse(`lieu inconnu « ${lieu} » (${Object.keys(content.places).join(', ')})`);
  if (quete !== null && !(quete in place.quests))
    throw new ErreurAnalyse(
      `suite inconnue « ${quete} » dans ${lieu} (${Object.keys(place.quests).join(', ')})`,
    );
  const horizon = reglages.horizon.jours;
  const a = new Chronologie(content, 'saisons', horizon).calculer();
  const b = new Chronologie(content, 'aveugle', horizon).calculer();
  const constats = controler(
    {
      content,
      place,
      lieu,
      reglages,
      a,
      b,
      acces: new Acces(place, tram.now()?.tramLinks(content, lieu) ?? []),
    },
    quete,
  );
  const suites = Object.values(place.quests)
    .filter((l) => quete === null || l.id === quete)
    .map((l): JoursSuite => {
      const etapes = l.chapters.flatMap((c) => c.steps);
      return {
        id: l.id,
        titre: l.title,
        kind: l.kind,
        ouverte: a.quetes.get(l.id) ?? JAMAIS,
        finie: a.quetesFinies.get(l.id) ?? JAMAIS,
        finieAveugle: b.quetesFinies.get(l.id) ?? JAMAIS,
        etapes: etapes.filter((s) => a.etapes.has(cleEtape(l.id, s.id))).length,
      };
    });
  return {
    lieu,
    quete,
    constats,
    suites,
    arrivee: a.lieux.get(lieu) ?? JAMAIS,
    horizon,
    supposes: a.faitsSupposes.size,
    nonDates: [...a.faitsNonDates].sort(),
    passes: Math.max(a.passes, b.passes),
    reglages,
    ms: Math.round(performance.now() - debut),
  };
}
