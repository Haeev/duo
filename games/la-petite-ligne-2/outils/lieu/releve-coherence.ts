/**
 * Le contrôle de cohérence d'un lieu entier, sous Node: il lit le plan, les fiches, les règles de
 * pose et les logements, contrôle chaque intérieur (`coherence.ts`) et met le résultat en texte,
 * en JSON ou en Markdown (le relevé des documents). `pnpm coherence` et `pnpm lieu` s'en servent.
 */
import {
  compter,
  controlerDehors,
  controlerInterieur,
  type Diagnostic,
  type Rapport,
} from './coherence.ts';
import type { DonneesPose } from './pose.ts';
import { ErreurPlan, type PlanSource } from './schema.ts';
import { chargerDonneesPose, chargerLogements, complementsLogements } from './source-pose.ts';
import { dossierPlan, lirePlan, PAQUET } from './source.ts';

/** Préfixe d'une cible du dehors: `dehors:<zone>`. */
export const PREFIXE_DEHORS = 'dehors:';

export interface ReleveLieu {
  readonly lieu: string;
  readonly rapports: readonly Rapport[];
  readonly donnees: DonneesPose;
  /** Durée du contrôle, lectures comprises (ms). */
  readonly ms: number;
}

/**
 * Contrôle les intérieurs d'un lieu (tous, ou `cible` seul), ou une zone du dehors
 * (`dehors:<zone>`). Les fenêtres contrôlées sont celles que le plan déclare (`jeu.windows`):
 * celles que le rendu déduit des façades se passent par `Complements.fenetres` (l'Atelier).
 */
export function controlerLieu(
  lieu: string,
  cible: string | null = null,
  paquet: string = PAQUET,
): ReleveLieu {
  const started = performance.now();
  const plan = lirePlan(dossierPlan(lieu, paquet));
  const donnees = chargerDonneesPose(paquet);
  const rapports = controlerPlan(plan, donnees, cible, chargerLogements(lieu, paquet));
  return { lieu, rapports, donnees, ms: Math.round(performance.now() - started) };
}

/** Le même contrôle sur un plan déjà lu (les tests et l'Atelier le tiennent en mémoire). */
export function controlerPlan(
  plan: PlanSource,
  donnees: DonneesPose,
  cible: string | null,
  logements: Parameters<typeof complementsLogements>[1],
): Rapport[] {
  if (cible?.startsWith(PREFIXE_DEHORS) === true) {
    const zone = cible.slice(PREFIXE_DEHORS.length);
    const rapport = controlerDehors(plan, zone, donnees);
    if (rapport === null)
      throw new ErreurPlan([
        `zone inconnue « ${zone} » (dehors/zones.json: ${Object.keys(plan.zones.zones).join(', ')})`,
      ]);
    return [rapport];
  }
  if (cible !== null && !Object.hasOwn(plan.interieurs, cible))
    throw new ErreurPlan([
      `intérieur inconnu « ${cible} » (${Object.keys(plan.interieurs).join(', ')}; ou ${PREFIXE_DEHORS}<zone>)`,
    ]);
  return Object.values(plan.interieurs)
    .filter((it) => cible === null || it.id === cible)
    .map((it) => controlerInterieur(it, donnees, complementsLogements(it, logements)));
}

function fr(n: number): string {
  return String(n).replace('.', ',');
}

const COTE_ROTATION = ['sud', 'est', 'nord', 'ouest'] as const;

function direProposition(d: Diagnostic): string | null {
  if (d.proposition === undefined) return null;
  const { id, x, y, rotation } = d.proposition;
  const qui = id === d.sujet ? '' : `déplacer « ${id} » en `;
  return `${qui}(${fr(x)}; ${fr(y)}), rotation ${String(rotation)} (façade au ${COTE_ROTATION[rotation]})`;
}

function total(rapports: readonly Rapport[]): {
  erreurs: number;
  alertes: number;
  acceptes: number;
} {
  let erreurs = 0;
  let alertes = 0;
  let acceptes = 0;
  for (const r of rapports) {
    erreurs += r.diagnostics.filter((d) => d.gravite === 'erreur').length;
    alertes += r.diagnostics.filter((d) => d.gravite === 'alerte').length;
    acceptes += r.acceptes.length;
  }
  return { erreurs, alertes, acceptes };
}

/** Une ligne: le bilan d'un lieu (celle que `pnpm lieu` affiche). */
export function bilan(releve: ReleveLieu): string {
  const { erreurs, alertes, acceptes } = total(releve.rapports);
  return `cohérence des intérieurs de ${releve.lieu}: ${String(erreurs)} erreur(s), ${String(alertes)} alerte(s), ${String(acceptes)} exception(s) acceptée(s), en ${String(releve.ms)} ms`;
}

/** Le relevé lisible au terminal. */
export function texteReleve(releve: ReleveLieu): string {
  const lignes: string[] = [];
  for (const r of releve.rapports) {
    const t = total([r]);
    lignes.push(
      `== ${r.id} (${r.nom}): ${String(t.erreurs)} erreur(s), ${String(t.alertes)} alerte(s)${t.acceptes > 0 ? `, ${String(t.acceptes)} acceptée(s)` : ''}`,
    );
    for (const d of r.diagnostics) {
      lignes.push(
        `  ${d.gravite === 'erreur' ? 'ERREUR' : 'alerte'}  ${d.regle.padEnd(20)} ${d.message}`,
      );
      const proposition = direProposition(d);
      if (proposition !== null) lignes.push(`  ${' '.repeat(28)} proposé: ${proposition}`);
    }
    for (const d of r.acceptes)
      lignes.push(`  accepté ${d.regle.padEnd(20)} ${d.message} (raison: ${d.accepte ?? ''})`);
  }
  lignes.push('', 'par règle (erreurs, alertes):');
  for (const c of compter(releve.rapports))
    lignes.push(
      `  ${c.regle.padEnd(20)} ${String(c.erreurs).padStart(3)} ${String(c.alertes).padStart(4)}`,
    );
  lignes.push(bilan(releve));
  return lignes.join('\n');
}

/** Le relevé en JSON (diagnostics, propositions et opérations de l'éditeur compris). */
export function jsonReleve(releve: ReleveLieu): string {
  return `${JSON.stringify(
    {
      lieu: releve.lieu,
      total: total(releve.rapports),
      parRegle: compter(releve.rapports),
      rapports: releve.rapports,
    },
    null,
    1,
  )}\n`;
}

function ligneMarkdown(d: Diagnostic): string {
  const proposition = direProposition(d);
  return `- \`${d.regle}\`: ${d.message}.${proposition === null ? '' : ` **Proposé**: ${proposition}.`}`;
}

/** Le relevé en Markdown: le tableau par règle, puis chaque intérieur, erreurs avant alertes. */
export function markdownReleve(releve: ReleveLieu): string {
  const { rapports, donnees } = releve;
  const t = total(rapports);
  const out: string[] = [
    `Relevé produit par \`pnpm coherence ${releve.lieu} --releve\`: ${String(rapports.length)} intérieurs, **${String(t.erreurs)} erreurs**, **${String(t.alertes)} alertes**, ${String(t.acceptes)} exception(s) acceptée(s).`,
    '',
    '### Par règle',
    '',
    '| Règle | Ce qu’elle vérifie | Erreurs | Alertes |',
    '|---|---|---|---|',
  ];
  for (const c of compter(rapports))
    out.push(
      `| \`${c.regle}\` | ${donnees.regles.regles[c.regle].dit} | ${String(c.erreurs)} | ${String(c.alertes)} |`,
    );
  out.push('', '### Par intérieur', '', '| Intérieur | Erreurs | Alertes |', '|---|---|---|');
  for (const r of rapports) {
    const un = total([r]);
    out.push(`| \`${r.id}\` (${r.nom}) | ${String(un.erreurs)} | ${String(un.alertes)} |`);
  }
  for (const r of rapports) {
    out.push('', `### \`${r.id}\`: ${r.nom}`, '');
    const pieces = r.pieces
      .map(
        (p) =>
          `« ${p.nom} » (${p.fonctions.length > 0 ? p.fonctions.join(', ') : 'sans fonction'}; ${String(p.libres)} cases libres sur ${String(p.cases)})`,
      )
      .join('; ');
    out.push(`Pièces: ${pieces}.`);
    if (r.zonesJoueur.length > 0)
      out.push(
        '',
        `Pièces où le joueur pose ses meubles: ${r.zonesJoueur
          .map(
            (z) =>
              `« ${z.nom} » (débloque ${z.fonctions.join(', ')}; ${String(z.libres)} cases libres sur ${String(z.cases)})`,
          )
          .join('; ')}.`,
      );
    const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
    const alertes = r.diagnostics.filter((d) => d.gravite === 'alerte');
    if (erreurs.length + alertes.length === 0) out.push('', 'Rien à signaler.');
    if (erreurs.length > 0)
      out.push('', `**Erreurs (${String(erreurs.length)})**`, '', ...erreurs.map(ligneMarkdown));
    if (alertes.length > 0)
      out.push('', `**Alertes (${String(alertes.length)})**`, '', ...alertes.map(ligneMarkdown));
    if (r.acceptes.length > 0)
      out.push(
        '',
        `**Acceptés (${String(r.acceptes.length)})**`,
        '',
        ...r.acceptes.map((d) => `- \`${d.regle}\`: ${d.message}. Raison: ${d.accepte ?? ''}.`),
      );
  }
  return `${out.join('\n')}\n`;
}
