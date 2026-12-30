/**
 * L'adaptateur entre l'Atelier et le contrôle de cohérence du plan (`outils/lieu/coherence.ts`,
 * outil C1): `comparer` et `enregistrer` jugent chaque intérieur touché, et les zones du dehors
 * où un meuble a bougé, avec les mêmes règles que `pnpm coherence`. Celles des arbres du dehors
 * (`controlerArbres`) et des portes de bâtiment (`controlerPortes`) lisent la carte: `controleArbres` la fabrique en mémoire et rend ce qui cite
 * un arbre ou un meuble touché.
 *
 * Les logements comptent: les pièces où le joueur pose ses meubles et le mobilier posé d'office
 * font partie de ce que l'on contrôle. Un logement que les opérations retouchent est lu tel qu'il
 * serait après elles, les autres depuis le dépôt.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  accepter,
  controlerArbres,
  largeursDesPortes,
  lireEssences,
  lireExceptions,
  lireTailles,
  type CarteArbres,
  type DiagnosticArbre,
  type FicheArbre,
} from '../coherence.ts';
import { fabriquer } from '../lieu/chaine.ts';
import { controlerPortes } from '../lieu/coherence-portes.ts';
import { controlerDehors, controlerInterieur, type Diagnostic } from '../lieu/coherence.ts';
import { calculerEtages } from '../lieu/etages.ts';
import { dans as dansPolygone } from '../lieu/geometrie.ts';
import type { PlanSource } from '../lieu/schema.ts';
import { chargerContexte } from '../lieu/source.ts';
import {
  chargerDonneesPose,
  chargerLogements,
  complementsLogements,
  dossierPose,
  lireLogement,
  type LogementLu,
} from '../lieu/source-pose.ts';
import {
  chargerFiches,
  type CibleControle,
  type ContexteControle,
  type DiagnosticControle,
  type FichesMeubles,
} from './controle.ts';

const COTES = ['façade au sud', 'façade à l’est', 'façade au nord', 'façade à l’ouest'] as const;

function fr(n: number): string {
  return String(n).replace('.', ',');
}

function versAtelier(d: Diagnostic): DiagnosticControle {
  const p = d.proposition;
  const propose =
    p === undefined
      ? ''
      : ` Proposé: « ${p.id} » en (${fr(p.x)}; ${fr(p.y)}), ${COTES[p.rotation]}.`;
  const meuble = d.ids[0];
  return {
    niveau: d.gravite,
    message: `[${d.regle}] ${d.message}.${propose}`,
    ...(meuble === undefined ? {} : { meuble }),
  };
}

/** Les logements du lieu, ceux que les opérations retouchent pris dans leur état contrôlé. */
function logementsControles(contexte: ContexteControle): LogementLu[] {
  const retouches = [...contexte.logements].map(([chemin, doc]) => lireLogement(doc, chemin));
  const ids = new Set(retouches.map((l) => l.id));
  return [
    ...chargerLogements(contexte.lieu, contexte.paquet).filter((l) => !ids.has(l.id)),
    ...retouches,
  ];
}

export function controleAtelier(
  cible: CibleControle,
  _fiches: FichesMeubles,
  contexte: ContexteControle,
): DiagnosticControle[] {
  const donnees = chargerDonneesPose(contexte.paquet);
  if (cible.genre === 'interieur') {
    const complements = complementsLogements(cible.interieur, logementsControles(contexte));
    return controlerInterieur(cible.interieur, donnees, complements).diagnostics.map(versAtelier);
  }
  // Dehors: seules les zones où un meuble touché se trouve, et seuls les diagnostics qui le citent.
  const touches = new Set(cible.touches);
  const out: DiagnosticControle[] = [];
  for (const [zone, def] of Object.entries(contexte.plan.zones.zones)) {
    const concernee = cible.meubles.some(
      (m) => touches.has(m.id) && dansPolygone(def.poly, m.x, m.y),
    );
    if (!concernee) continue;
    const rapport = controlerDehors(contexte.plan, zone, donnees);
    for (const d of rapport?.diagnostics ?? [])
      if (d.ids.some((id) => touches.has(id))) out.push(versAtelier(d));
  }
  return out;
}

/** Les modèles d'arbres du paquet; aucun sans manifeste des décors (paquets d'essai). */
function essencesDe(paquet: string): ReadonlySet<string> {
  return existsSync(path.join(paquet, 'assets/commun/decors/decors.json'))
    ? lireEssences(paquet)
    : new Set();
}

/** Les types de meubles du jeu qui sont des arbres. */
export function typesDArbres(paquet: string): ReadonlySet<string> {
  const essences = essencesDe(paquet);
  return new Set(
    [...chargerFiches(paquet)].flatMap(([type, { model }]) =>
      typeof model === 'string' && essences.has(model) ? [type] : [],
    ),
  );
}

/** Les diagnostics des arbres et des portes de bâtiment pour ce plan, exceptions du lieu ôtées. */
async function arbresDuPlan(
  plan: PlanSource,
  lieu: string,
  paquet: string,
): Promise<readonly DiagnosticArbre[]> {
  const { fichiers } = await fabriquer(plan, chargerContexte(lieu, paquet), paquet);
  // La carte et les fiches sortent de la chaîne et du dépôt, déjà validées par leurs schémas.
  const carte = JSON.parse(fichiers.get('carte.json') ?? '{}') as CarteArbres;
  const fiches = chargerFiches(paquet) as ReadonlyMap<string, unknown> as ReadonlyMap<
    string,
    FicheArbre
  >;
  const { etages, lieu: fiche } = plan;
  const relief =
    etages === undefined
      ? []
      : calculerEtages(etages, carte.width, carte.height, fiche.taille.hauteur).natures;
  const soutenements = new Set(relief.flatMap((n, i) => (n === 'mur' ? [i] : [])));
  const trouves = controlerArbres(
    { ...carte, soutenements },
    fiches,
    lireEssences(paquet),
    lireTailles(paquet),
  );
  // Un paquet d'essai peut n'avoir aucune règle de pose: il n'a pas non plus celle des portes.
  const portes = existsSync(path.join(dossierPose(paquet), 'regles.json'))
    ? controlerPortes(carte, chargerDonneesPose(paquet), largeursDesPortes(lieu, paquet))
    : [];
  return accepter([...trouves, ...portes], lireExceptions(lieu, paquet)).diagnostics;
}

/**
 * Les règles des arbres et des portes de bâtiment après des opérations du dehors: ce qui cite un objet touché. Un arbre qui n'a
 * pas bougé garde son défaut d'avant (`ancien`); d'une place interdite à une autre, il est refusé.
 */
export async function controleArbres(
  avant: PlanSource,
  apres: PlanSource,
  touches: readonly string[],
  lieu: string,
  paquet: string,
): Promise<DiagnosticControle[]> {
  if (touches.length === 0 || essencesDe(paquet).size === 0) return [];
  const cite = (d: DiagnosticArbre): boolean =>
    touches.some((id) => d.id === id || d.raison.includes(`« ${id} »`));
  const trouves = (await arbresDuPlan(apres, lieu, paquet)).filter(cite);
  if (trouves.length === 0) return [];
  const cle = (d: DiagnosticArbre): string => [d.regle, d.id, d.x, d.y, d.raison].join('|');
  const connus = new Set((await arbresDuPlan(avant, lieu, paquet)).map(cle));
  return trouves.map((d) => ({
    niveau: d.gravite,
    message: `dehors: [${d.regle}] « ${d.id} » (${fr(d.x)}; ${fr(d.y)}): ${d.raison}`,
    meuble: d.id,
    ...(connus.has(cle(d)) ? { ancien: true } : {}),
  }));
}
