/** Le relevé de l'analyse des quêtes: au terminal, en JSON (l'Atelier), en Markdown (documents). */
import { JAMAIS, type Jour } from './chronologie.ts';
import type { Constat, Releve } from './index.ts';
import { GRAVITES, REGLES, type Gravite, type Regle } from './regles.ts';

interface Compte {
  readonly regle: Regle;
  readonly erreurs: number;
  readonly alertes: number;
  readonly infos: number;
}

function compter(constats: readonly Constat[]): Compte[] {
  return REGLES.map((regle) => {
    const de = constats.filter((c) => c.regle === regle);
    const n = (g: Gravite): number => de.filter((c) => c.gravite === g).length;
    return { regle, erreurs: n('erreur'), alertes: n('alerte'), infos: n('info') };
  });
}

function total(constats: readonly Constat[]): Record<Gravite, number> {
  const out: Record<Gravite, number> = { erreur: 0, alerte: 0, info: 0 };
  for (const c of constats) out[c.gravite] += 1;
  return out;
}

function jour(j: Jour): string {
  return j === JAMAIS ? 'jamais' : String(j);
}

function ou(c: Constat): string {
  if (c.quete === null) return c.sujet ?? '(lieu)';
  return c.etape === null ? c.quete : `${c.quete} / ${c.etape}`;
}

/** Une ligne: le bilan. */
export function bilan(r: Releve): string {
  const t = total(r.constats);
  const cible = r.quete === null ? r.lieu : `${r.lieu}, suite ${r.quete}`;
  return `analyse des quêtes de ${cible}: ${String(t.erreur)} erreur(s), ${String(t.alerte)} alerte(s), ${String(t.info)} information(s), en ${String(r.ms)} ms`;
}

const ETIQUETTES: Record<Gravite, string> = { erreur: 'ERREUR', alerte: 'alerte', info: 'info  ' };

export function texteReleve(r: Releve): string {
  const lignes: string[] = [];
  const tries = [...r.constats].sort(
    (x, y) => GRAVITES.indexOf(x.gravite) - GRAVITES.indexOf(y.gravite),
  );
  for (const c of tries) {
    lignes.push(`${ETIQUETTES[c.gravite]}  ${c.regle.padEnd(15)} ${ou(c)}: ${c.quoi}`);
    lignes.push(`${' '.repeat(25)}pourquoi: ${c.pourquoi}`);
    lignes.push(`${' '.repeat(25)}corriger: ${c.comment}`);
  }
  lignes.push('', 'par règle (erreurs, alertes, informations):');
  for (const c of compter(r.constats))
    lignes.push(
      `  ${c.regle.padEnd(15)} ${String(c.erreurs).padStart(3)} ${String(c.alertes).padStart(4)} ${String(c.infos).padStart(4)}`,
    );
  lignes.push(bilan(r));
  return lignes.join('\n');
}

export function jsonReleve(r: Releve): string {
  return `${JSON.stringify(
    {
      lieu: r.lieu,
      quete: r.quete,
      total: total(r.constats),
      parRegle: compter(r.constats),
      suites: r.suites.map((s) => ({
        ...s,
        ouverte: jour(s.ouverte),
        finie: jour(s.finie),
        finieAveugle: jour(s.finieAveugle),
      })),
      constats: r.constats,
      limites: { faitsSupposes: r.supposes, faitsNonDates: r.nonDates, horizon: r.horizon },
      ms: r.ms,
    },
    null,
    1,
  )}\n`;
}

function ligne(c: Constat): string {
  return `- \`${c.regle}\`, **${ou(c)}**: ${c.quoi}. *Pourquoi*: ${c.pourquoi}. *Corriger*: ${c.comment}.`;
}

/** Le relevé en Markdown: bilan par règle, chronologie des suites, constats par gravité. */
export function markdownReleve(r: Releve): string {
  const t = total(r.constats);
  const out: string[] = [
    `Relevé produit par \`pnpm analyser quetes ${r.lieu} --releve\`: **${String(t.erreur)} erreurs**, **${String(t.alerte)} alertes**, ${String(t.info)} informations, en ${String(r.ms)} ms. Arrivée au plus tôt dans le lieu: jour ${jour(r.arrivee)}; horizon: ${String(r.horizon)} jours.`,
    '',
    '### Par règle',
    '',
    '| Règle | Ce qu’elle vérifie | Erreurs | Alertes | Infos |',
    '|---|---|---|---|---|',
  ];
  for (const c of compter(r.constats))
    out.push(
      `| \`${c.regle}\` | ${r.reglages.regles[c.regle].dit} | ${String(c.erreurs)} | ${String(c.alertes)} | ${String(c.infos)} |`,
    );
  out.push(
    '',
    '### Chronologie au plus tôt',
    '',
    'Jour où chaque suite s’ouvre et se finit au plus tôt (jour 1: premier jour du printemps), puis le même calcul quand saisons et météo sont toujours favorables. Un écart entre les deux dernières colonnes est une attente de saison.',
    '',
    '| Suite | Sorte | Étapes | Ouverte | Finie | Finie sans saisons |',
    '|---|---|---|---|---|---|',
  );
  for (const s of r.suites)
    out.push(
      `| \`${s.id}\` (${s.titre}) | ${s.kind} | ${String(s.etapes)} | ${jour(s.ouverte)} | ${jour(s.finie)} | ${jour(s.finieAveugle)} |`,
    );
  for (const [gravite, titre] of [
    ['erreur', 'Erreurs'],
    ['alerte', 'Alertes'],
  ] as const) {
    const liste = r.constats.filter((c) => c.gravite === gravite);
    out.push('', `### ${titre} (${String(liste.length)})`, '');
    if (liste.length === 0) out.push('Aucune.');
    for (const regle of REGLES) {
      const de = liste.filter((c) => c.regle === regle);
      if (de.length === 0) continue;
      out.push(`**\`${regle}\`** (${String(de.length)})`, '', ...de.map(ligne), '');
    }
  }
  const infos = r.constats.filter((c) => c.gravite === 'info');
  out.push('', `### Étapes à deux, à relire (${String(infos.length)})`, '');
  if (infos.length > 0) {
    out.push('| Étape | Pourquoi à deux | Objectif affiché |', '|---|---|---|');
    for (const c of infos) out.push(`| ${ou(c)} | ${c.pourquoi} | ${c.quoi} |`);
  }
  out.push(
    '',
    `Faits lus que l’analyse suppose vrais (écrits par le moteur hors des données: souvenirs, cadeaux, rencontres): ${String(r.supposes)}. Faits écrits par une donnée que l’analyse ne sait pas dater: ${r.nonDates.length === 0 ? 'aucun' : r.nonDates.map((k) => `\`${k}\``).join(', ')}.`,
  );
  return out.join('\n');
}
