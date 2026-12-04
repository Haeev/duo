/**
 * L'adaptateur entre l'Atelier et le contrôle de cohérence du plan (`outils/lieu/coherence.ts`,
 * outil C1): `comparer` et `enregistrer` jugent chaque intérieur touché, et les zones du dehors
 * où un meuble a bougé, avec les mêmes règles que `pnpm coherence`.
 *
 * Les logements comptent: les pièces où le joueur pose ses meubles et le mobilier posé d'office
 * font partie de ce que l'on contrôle. Un logement que les opérations retouchent est lu tel qu'il
 * serait après elles, les autres depuis le dépôt.
 */
import { controlerDehors, controlerInterieur, type Diagnostic } from '../lieu/coherence.ts';
import { dans as dansPolygone } from '../lieu/geometrie.ts';
import {
  chargerDonneesPose,
  chargerLogements,
  complementsLogements,
  lireLogement,
  type LogementLu,
} from '../lieu/source-pose.ts';
import type {
  CibleControle,
  ContexteControle,
  DiagnosticControle,
  FichesMeubles,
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
