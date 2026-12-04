/**
 * L'Atelier, outil E2: le graphe des quêtes d'un lieu. Les suites et ce qui les ouvre, les étapes
 * de chacune avec ce qu'elles demandent et ce qu'elles débloquent, et le jour au plus tôt de
 * l'analyse E1 (`analyse/chronologie.ts`, réutilisée telle quelle). Trois sorties: un SVG (les
 * suites en vue d'ensemble, ou les étapes d'une seule suite), du JSON, un document Markdown.
 *
 * Sous Node, le code du jeu demande les crochets de `analyse/crochets.ts` (installés par le pilote).
 */
import type { Content } from '../../src/donnees/charger.ts';
import type {
  QuestLineDef,
  QuestStepDef,
  StepCondition,
  StepEffect,
} from '../../src/donnees/schemas/quete.ts';
import { prerequisites } from '../../src/simulation/quetes/moteur.ts';
import { Chronologie, cleEtape, JAMAIS, parcourir, type Jour } from '../analyse/chronologie.ts';

export class ErreurGraphe extends Error {
  override name = 'ErreurGraphe';
}

export interface Etape {
  readonly id: string;
  readonly chapitre: string;
  readonly objectif: string;
  readonly cible: string | null;
  readonly aDeux: boolean;
  /** Ce que l'étape demande (conditions de `done`) et ce qu'elle débloque (effets au début et à la fin). */
  readonly demande: readonly string[];
  readonly debloque: readonly string[];
  readonly apres: readonly string[];
  readonly ouverte: Jour;
  readonly franchie: Jour;
}

/** Ce qui ouvre une suite: l'étape d'une autre suite, un événement, une autre condition. */
export interface Ouverture {
  readonly sorte: 'suite' | 'ouvre' | 'evenement' | 'autre';
  readonly quete: string | null;
  readonly etape: string | null;
  readonly texte: string;
}

export interface Suite {
  readonly id: string;
  readonly titre: string;
  readonly kind: string;
  readonly acte: number | null;
  readonly saga: string | null;
  readonly donneur: string | null;
  readonly ouvertures: readonly Ouverture[];
  readonly ouvre: readonly string[];
  readonly ouverte: Jour;
  readonly finie: Jour;
  readonly finieAveugle: Jour;
  readonly chapitres: readonly { id: string; titre: string; etapes: readonly Etape[] }[];
  /** Colonne dans la vue d'ensemble (0: rien ne l'ouvre dans les suites). */
  readonly rang: number;
}

export interface Graphe {
  readonly lieu: string;
  readonly suites: readonly Suite[];
  readonly ms: number;
}

function jour(j: Jour): string {
  return j === JAMAIS ? 'jamais' : `j. ${String(j)}`;
}

type Noeud = Record<string, unknown>;

function reste(noeud: Noeud, sauf: readonly string[]): string {
  const parts = Object.entries(noeud)
    .filter(([k]) => k !== 'type' && !sauf.includes(k))
    .map(
      ([k, v]) =>
        `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v as string | number | boolean)}`,
    );
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
}

function dire(c: Noeud): string {
  const type = String(c.type);
  const n = (k: string): string => String(c[k]);
  switch (type) {
    case 'deliver':
      return `remettre ${n('count')} ${n('item')} à ${n('villager')}`;
    case 'reach':
      return `aller à ${n('point')}${c.who === 'both' ? ' (à deux)' : ''}`;
    case 'talked':
      return `parler: dialogue ${n('dialogue')}${c.node === undefined ? '' : `, nœud ${n('node')}`}`;
    case 'together':
      return 'être ensemble';
    case 'posture':
      return `${c.posture === 'sit' ? "s'asseoir" : 'se coucher'}${c.who === 'both' ? ' (à deux)' : ''}`;
    case 'scene_seen':
      return `voir la scène ${n('scene')}`;
    case 'quest_step':
      return `étape ${n('quest')}${c.step === undefined ? '' : ` / ${n('step')}`}`;
    case 'item_in_bag':
      return `avoir ${n('count')} ${n('item')} en main`;
    case 'item_owned':
      return `posséder ${n('count')} de ${JSON.stringify(c.items)}`;
    case 'remembered':
      return `fait ${n('key')}`;
    case 'event_is':
      return `événement ${JSON.stringify(c.events)} ${n('when')}`;
    case 'not':
      return `pas (${dire(c.condition as Noeud)})`;
    case 'all':
    case 'any':
      return `${type === 'all' ? 'tout' : 'un de'}: ${(c.conditions as Noeud[]).map(dire).join('; ')}`;
    case 'open_quest':
      return `ouvre la suite ${n('quest')}`;
    case 'unlock_zone':
      return `ouvre la zone ${n('zone')}`;
    case 'villager_arrives':
      return `fait arriver ${n('villager')}`;
    case 'play_scene':
      return `lance la scène ${n('scene')}`;
    case 'travel_to':
      return `départ vers ${n('place')}`;
    case 'give_item':
      return `donne ${n('count')} ${n('item')}`;
    case 'take_item':
      return `reprend ${n('count')} ${n('item')}`;
    case 'remember':
      return `retient ${n('key')}`;
    default:
      return `${type}${reste(c, [])}`;
  }
}

function conditions(list: readonly StepCondition[]): string[] {
  return list.map((c) => dire(c as unknown as Noeud));
}

function effets(list: readonly StepEffect[], quand: string): string[] {
  return list.map((e) => `${dire(e as unknown as Noeud)}${quand}`);
}

/** Les conditions `quest_step` d'une liste (en profondeur): l'étape ou la suite dont on dépend. */
function dependances(list: readonly StepCondition[]): { quete: string; etape: string | null }[] {
  const out: { quete: string; etape: string | null }[] = [];
  parcourir(list, (nd) => {
    if (nd.type === 'quest_step' && typeof nd.quest === 'string')
      out.push({ quete: nd.quest, etape: typeof nd.step === 'string' ? nd.step : null });
  });
  return out;
}

function ouverts(step: QuestStepDef): string[] {
  const out: string[] = [];
  parcourir([...step.onStart, ...step.onDone], (nd) => {
    if (nd.type === 'open_quest' && typeof nd.quest === 'string') out.push(nd.quest);
  });
  return out;
}

export function construireGraphe(content: Content, lieu: string, horizon: number): Graphe {
  const debut = performance.now();
  const place = content.places[lieu];
  if (place === undefined)
    throw new ErreurGraphe(`lieu inconnu « ${lieu} » (${Object.keys(content.places).join(', ')})`);
  const a = new Chronologie(content, 'saisons', horizon).calculer();
  const b = new Chronologie(content, 'aveugle', horizon).calculer();
  const lignes = Object.values(place.quests);

  const parents = new Map<string, Ouverture[]>();
  const enfants = new Map<string, Set<string>>();
  const lier = (parent: string, enfant: string, o: Ouverture): void => {
    parents.set(enfant, [...(parents.get(enfant) ?? []), o]);
    enfants.set(parent, (enfants.get(parent) ?? new Set()).add(enfant));
  };
  for (const l of lignes) {
    for (const d of dependances(l.requires))
      if (d.quete in place.quests)
        lier(d.quete, l.id, {
          sorte: 'suite',
          quete: d.quete,
          etape: d.etape,
          texte: d.etape === null ? `fin de ${d.quete}` : `${d.quete} / ${d.etape}`,
        });
    parcourir(l.requires, (nd) => {
      if (nd.type === 'event_is' && Array.isArray(nd.events))
        parents.set(l.id, [
          ...(parents.get(l.id) ?? []),
          {
            sorte: 'evenement',
            quete: null,
            etape: null,
            texte: `événement ${nd.events.join(', ')}`,
          },
        ]);
    });
    if (l.requires.length === 0 && !(parents.get(l.id)?.length ?? 0))
      parents.set(l.id, [
        ...(parents.get(l.id) ?? []),
        { sorte: 'autre', quete: null, etape: null, texte: 'dès le début' },
      ]);
    for (const step of l.chapters.flatMap((c) => c.steps))
      for (const cible of ouverts(step))
        if (cible in place.quests && cible !== l.id)
          lier(l.id, cible, {
            sorte: 'ouvre',
            quete: l.id,
            etape: step.id,
            texte: `${l.id} / ${step.id} ouvre la suite`,
          });
  }

  const rangs = new Map<string, number>();
  const rang = (id: string, pile: readonly string[]): number => {
    const connu = rangs.get(id);
    if (connu !== undefined) return connu;
    if (pile.includes(id)) return 0;
    const ps = (parents.get(id) ?? []).flatMap((o) => (o.quete === null ? [] : [o.quete]));
    const r = ps.length === 0 ? 0 : 1 + Math.max(...ps.map((p) => rang(p, [...pile, id])));
    rangs.set(id, r);
    return r;
  };

  const suites: Suite[] = lignes.map((l: QuestLineDef): Suite => {
    const chapitres = l.chapters.map((c) => ({
      id: c.id,
      titre: c.title,
      etapes: c.steps.map((s, i): Etape => {
        const jours = a.etapes.get(cleEtape(l.id, s.id));
        return {
          id: s.id,
          chapitre: c.id,
          objectif: s.objective,
          cible:
            s.target === null ? null : 'point' in s.target ? s.target.point : s.target.villager,
          aDeux: s.together,
          demande: conditions(s.done),
          debloque: [...effets(s.onStart, ' (au début)'), ...effets(s.onDone, '')],
          apres: prerequisites(c, i),
          ouverte: jours?.ouverte ?? JAMAIS,
          franchie: jours?.franchie ?? JAMAIS,
        };
      }),
    }));
    return {
      id: l.id,
      titre: l.title,
      kind: l.kind,
      acte: l.saga?.act ?? null,
      saga: l.saga?.id ?? null,
      donneur: l.giver,
      ouvertures: parents.get(l.id) ?? [],
      ouvre: [...(enfants.get(l.id) ?? [])].sort(),
      ouverte: a.quetes.get(l.id) ?? JAMAIS,
      finie: a.quetesFinies.get(l.id) ?? JAMAIS,
      finieAveugle: b.quetesFinies.get(l.id) ?? JAMAIS,
      chapitres,
      rang: rang(l.id, []),
    };
  });
  suites.sort(
    (x, y) =>
      x.rang - y.rang ||
      (x.acte ?? 99) - (y.acte ?? 99) ||
      x.ouverte - y.ouverte ||
      x.id.localeCompare(y.id),
  );
  return { lieu, suites, ms: Math.round(performance.now() - debut) };
}

// ---------------------------------------------------------------------------------------------
// Texte, JSON, Markdown

export function texteGraphe(g: Graphe): string {
  const out = [`graphe des quêtes de ${g.lieu}: ${String(g.suites.length)} suites`, ''];
  for (const s of g.suites) {
    const n = s.chapitres.reduce((t, c) => t + c.etapes.length, 0);
    out.push(
      `${s.id} (${s.titre}), ${s.kind}${s.acte === null ? '' : `, acte ${String(s.acte)}`}, ${String(n)} étapes, ouverte ${jour(s.ouverte)}, finie ${jour(s.finie)}`,
      `  ouverte par: ${s.ouvertures.map((o) => o.texte).join(' ; ') || '-'}`,
      `  ouvre: ${s.ouvre.join(', ') || '-'}`,
    );
  }
  out.push('', `en ${String(g.ms)} ms`);
  return out.join('\n');
}

export function jsonGraphe(g: Graphe): string {
  const j = (x: Jour): number | null => (x === JAMAIS ? null : x);
  return `${JSON.stringify(
    {
      lieu: g.lieu,
      suites: g.suites.map((s) => ({
        ...s,
        ouverte: j(s.ouverte),
        finie: j(s.finie),
        finieAveugle: j(s.finieAveugle),
        chapitres: s.chapitres.map((c) => ({
          ...c,
          etapes: c.etapes.map((e) => ({ ...e, ouverte: j(e.ouverte), franchie: j(e.franchie) })),
        })),
      })),
      ms: g.ms,
    },
    null,
    1,
  )}\n`;
}

function cellule(t: string): string {
  return t.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function markdownGraphe(g: Graphe): string {
  const out: string[] = [
    `# Graphe des quêtes d'${g.lieu === 'aubrune' ? 'Aubrune' : g.lieu}`,
    '',
    `Document produit par \`pnpm atelier graphe quetes ${g.lieu} --markdown\` (outil E2 de l'Atelier). Les jours sont ceux de l'analyse statique E1 (\`pnpm analyser quetes ${g.lieu}\`): au plus tôt, pour un duo qui sait tout d'avance, au vrai calendrier des saisons (le jour 1 est le premier jour du printemps). Ne pas retoucher à la main: relancer la commande.`,
    '',
    '## Les suites et ce qui les ouvre',
    '',
    '| Suite | Sorte | Acte | Étapes | Ouverte par | Ouvre | Ouverte | Finie | Finie sans saisons |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const s of g.suites) {
    const n = s.chapitres.reduce((t, c) => t + c.etapes.length, 0);
    out.push(
      `| \`${s.id}\` (${cellule(s.titre)}) | ${s.kind} | ${s.acte === null ? '' : String(s.acte)} | ${String(n)} | ${cellule(s.ouvertures.map((o) => o.texte).join(' ; '))} | ${s.ouvre.map((o) => `\`${o}\``).join(', ')} | ${jour(s.ouverte)} | ${jour(s.finie)} | ${jour(s.finieAveugle)} |`,
    );
  }
  for (const s of g.suites) {
    out.push('', `## ${s.titre} (\`${s.id}\`)`, '');
    out.push(
      `${s.kind}${s.acte === null ? '' : `, acte ${String(s.acte)}`}${s.donneur === null ? '' : `, donnée par ${s.donneur}`}. Ouverte par: ${s.ouvertures.map((o) => o.texte).join(' ; ') || 'rien'}. Ouvre: ${s.ouvre.join(', ') || 'rien'}.`,
    );
    for (const c of s.chapitres) {
      out.push('', `### ${c.titre} (\`${c.id}\`)`, '');
      out.push(
        '| Étape | Après | Demande | Débloque | Ouverte | Franchie |',
        '|---|---|---|---|---|---|',
      );
      for (const e of c.etapes)
        out.push(
          `| \`${e.id}\`${e.aDeux ? ' (à deux)' : ''}: ${cellule(e.objectif)} | ${e.apres.map((x) => `\`${x}\``).join(', ')} | ${cellule(e.demande.join(' ; '))} | ${cellule(e.debloque.join(' ; '))} | ${jour(e.ouverte)} | ${jour(e.franchie)} |`,
        );
    }
  }
  return `${out.join('\n')}\n`;
}

// ---------------------------------------------------------------------------------------------
// SVG

function echapper(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Coupe un texte en lignes d'au plus `max` caractères, au plus `lignes` lignes. */
function couper(texte: string, max: number, lignes: number): string[] {
  const mots = texte.split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const m of mots) {
    if ((cur + ' ' + m).trim().length > max && cur !== '') {
      out.push(cur);
      cur = m;
    } else cur = (cur + ' ' + m).trim();
  }
  if (cur !== '') out.push(cur);
  if (out.length > lignes) {
    out.length = lignes;
    out[lignes - 1] = `${(out[lignes - 1] ?? '').slice(0, max - 1)}…`;
  }
  return out;
}

const GENRES: Readonly<Record<string, string>> = {
  main: '#2e5d8a',
  side: '#6b7f3a',
  errand: '#9a6b2b',
};

function texteSvg(x: number, y: number, t: string, taille: number, extra = ''): string {
  return `<text x="${String(x)}" y="${String(y)}" font-size="${String(taille)}" ${extra}>${echapper(t)}</text>`;
}

/** Vue d'ensemble: une boîte par suite, rangées en colonnes selon ce qui les ouvre. */
export function svgSuites(g: Graphe): string {
  const L = 360;
  const H = 104;
  const GX = 90;
  const GY = 22;
  const colonnes = new Map<number, Suite[]>();
  for (const s of g.suites) colonnes.set(s.rang, [...(colonnes.get(s.rang) ?? []), s]);
  const nbCol = Math.max(...colonnes.keys()) + 1;
  const hauteur = Math.max(...[...colonnes.values()].map((c) => c.length));
  const pos = new Map<string, { x: number; y: number }>();
  for (const [r, liste] of colonnes) {
    // Centrer chaque colonne sur la hauteur de la plus haute.
    const decal = ((hauteur - liste.length) * (H + GY)) / 2;
    liste.forEach((s, i) => pos.set(s.id, { x: 24 + r * (L + GX), y: 70 + decal + i * (H + GY) }));
  }
  const W = 48 + nbCol * L + (nbCol - 1) * GX;
  const T = 94 + hauteur * (H + GY);
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(W)}" height="${String(T)}" font-family="DejaVu Sans, sans-serif">`,
    '<rect width="100%" height="100%" fill="#f6f1e4"/>',
    texteSvg(
      24,
      30,
      `Quêtes de ${g.lieu}: les suites et ce qui les ouvre`,
      20,
      'font-weight="bold" fill="#2b2118"',
    ),
    texteSvg(
      24,
      50,
      "Flèche: la suite d'arrivée s'ouvre quand l'étape nommée est franchie. Jours: au plus tôt (analyse E1), j. 1 = premier jour du printemps. Bleu: principale, vert: secondaire.",
      11,
      'fill="#5b4a3a"',
    ),
    '<defs><marker id="f" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="#5b4a3a"/></marker></defs>',
  ];
  for (const s of g.suites) {
    const p = pos.get(s.id);
    if (p === undefined) continue;
    for (const o of s.ouvertures) {
      const q = o.quete === null ? undefined : pos.get(o.quete);
      if (q === undefined || o.quete === null) continue;
      const x1 = q.x + L;
      const y1 = q.y + H / 2;
      const x2 = p.x;
      const y2 = p.y + H / 2 + (o.sorte === 'ouvre' ? 14 : 0);
      const mx = (x1 + x2) / 2;
      out.push(
        `<path d="M${String(x1)},${String(y1)} C${String(mx)},${String(y1)} ${String(mx)},${String(y2)} ${String(x2 - 2)},${String(y2)}" fill="none" stroke="${o.sorte === 'ouvre' ? '#b3541e' : '#5b4a3a'}" stroke-width="1.6" marker-end="url(#f)"/>`,
        texteSvg(mx - 40, (y1 + y2) / 2 - 4, o.etape ?? 'fin', 9, 'fill="#5b4a3a"'),
      );
    }
  }
  for (const s of g.suites) {
    const p = pos.get(s.id);
    if (p === undefined) continue;
    const n = s.chapitres.reduce((t, c) => t + c.etapes.length, 0);
    const c = GENRES[s.kind] ?? '#555';
    out.push(
      `<rect x="${String(p.x)}" y="${String(p.y)}" width="${String(L)}" height="${String(H)}" rx="6" fill="#fffaf0" stroke="${c}" stroke-width="2"/>`,
      `<rect x="${String(p.x)}" y="${String(p.y)}" width="${String(L)}" height="24" rx="6" fill="${c}"/>`,
      texteSvg(
        p.x + 8,
        p.y + 17,
        couper(s.titre, 44, 1).join(''),
        13,
        'font-weight="bold" fill="#fff"',
      ),
      texteSvg(
        p.x + 8,
        p.y + 42,
        `${s.id}${s.acte === null ? '' : `, acte ${String(s.acte)}`}, ${String(n)} étapes`,
        10.5,
        'fill="#2b2118"',
      ),
      texteSvg(
        p.x + 8,
        p.y + 58,
        `ouverte ${jour(s.ouverte)}, finie ${jour(s.finie)}${s.finie !== s.finieAveugle ? ` (${jour(s.finieAveugle)} sans saisons)` : ''}`,
        10.5,
        'fill="#2b2118"',
      ),
    );
    const evt = s.ouvertures.filter((o) => o.quete === null).map((o) => o.texte);
    couper(evt.length === 0 ? '' : `ouverte par: ${evt.join(' ; ')}`, 58, 2).forEach((l, i) =>
      out.push(texteSvg(p.x + 8, p.y + 74 + i * 13, l, 10, 'fill="#7a5a2b" font-style="italic"')),
    );
  }
  out.push('</svg>');
  return out.join('\n');
}

/** Les étapes d'une suite: en colonne, une rangée par profondeur, côte à côte en parallèle. */
export function svgEtapes(g: Graphe, id: string): string {
  const s = g.suites.find((x) => x.id === id);
  if (s === undefined)
    throw new ErreurGraphe(`suite inconnue « ${id} » (${g.suites.map((x) => x.id).join(', ')})`);
  const L = 420;
  const H = 112;
  const GX = 26;
  const GY = 30;
  const etapes = s.chapitres.flatMap((c) => c.etapes);
  const profondeur = new Map<string, number>();
  const prof = (e: Etape, pile: readonly string[]): number => {
    const connu = profondeur.get(e.id);
    if (connu !== undefined) return connu;
    if (pile.includes(e.id)) return 0;
    const ps = e.apres.flatMap((a) => {
      const p = etapes.find((x) => x.id === a);
      return p === undefined ? [] : [prof(p, [...pile, e.id])];
    });
    const r = ps.length === 0 ? 0 : 1 + Math.max(...ps);
    profondeur.set(e.id, r);
    return r;
  };
  // Une nouvelle profondeur à chaque acte: un acte ne commence qu'après le précédent.
  let base = 0;
  const rangee = new Map<string, number>();
  for (const c of s.chapitres) {
    let max = 0;
    for (const e of c.etapes) {
      const r = base + prof(e, []);
      rangee.set(e.id, r);
      max = Math.max(max, r);
    }
    base = max + 1;
  }
  const lignes = new Map<number, Etape[]>();
  for (const e of etapes)
    lignes.set(rangee.get(e.id) ?? 0, [...(lignes.get(rangee.get(e.id) ?? 0) ?? []), e]);
  const largeurMax = Math.max(...[...lignes.values()].map((l) => l.length));
  const W = 48 + largeurMax * L + (largeurMax - 1) * GX;
  const nbL = Math.max(...lignes.keys()) + 1;
  const T = 90 + nbL * (H + GY);
  const pos = new Map<string, { x: number; y: number }>();
  for (const [r, liste] of lignes) {
    const decal = ((largeurMax - liste.length) * (L + GX)) / 2;
    liste.forEach((e, i) => pos.set(e.id, { x: 24 + decal + i * (L + GX), y: 76 + r * (H + GY) }));
  }
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(W)}" height="${String(T)}" font-family="DejaVu Sans, sans-serif">`,
    '<rect width="100%" height="100%" fill="#f6f1e4"/>',
    texteSvg(24, 30, `${s.titre} (${s.id}): les étapes`, 20, 'font-weight="bold" fill="#2b2118"'),
    texteSvg(
      24,
      50,
      `Ouverte par: ${s.ouvertures.map((o) => o.texte).join(' ; ') || 'rien'}. Ouvre: ${s.ouvre.join(', ') || 'rien'}. Jours au plus tôt (analyse E1).`,
      11,
      'fill="#5b4a3a"',
    ),
    '<defs><marker id="f" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="#5b4a3a"/></marker></defs>',
  ];
  for (const e of etapes) {
    const p = pos.get(e.id);
    if (p === undefined) continue;
    for (const a of e.apres) {
      const q = pos.get(a);
      if (q === undefined) continue;
      const x1 = q.x + L / 2;
      const y1 = q.y + H;
      const x2 = p.x + L / 2;
      const y2 = p.y;
      const my = (y1 + y2) / 2;
      out.push(
        `<path d="M${String(x1)},${String(y1)} C${String(x1)},${String(my)} ${String(x2)},${String(my)} ${String(x2)},${String(y2 - 2)}" fill="none" stroke="#5b4a3a" stroke-width="1.4" marker-end="url(#f)"/>`,
      );
    }
  }
  for (const e of etapes) {
    const p = pos.get(e.id);
    if (p === undefined) continue;
    out.push(
      `<rect x="${String(p.x)}" y="${String(p.y)}" width="${String(L)}" height="${String(H)}" rx="5" fill="#fffaf0" stroke="${e.aDeux ? '#a0452d' : '#2e5d8a'}" stroke-width="1.8"/>`,
      texteSvg(
        p.x + 8,
        p.y + 16,
        `${e.id}${e.aDeux ? ' (à deux)' : ''}`,
        12,
        'font-weight="bold" fill="#2b2118"',
      ),
      texteSvg(
        p.x + L - 8,
        p.y + 16,
        `${jour(e.ouverte)} → ${jour(e.franchie)}`,
        10.5,
        'text-anchor="end" fill="#5b4a3a"',
      ),
    );
    const blocs: [string, string, string][] = [
      ['', e.objectif, '#2b2118'],
      ['demande: ', e.demande.join(' ; '), '#1e5a38'],
      ['débloque: ', e.debloque.join(' ; ') || 'rien', '#8a4a14'],
    ];
    let y = p.y + 33;
    for (const [pre, t, c] of blocs) {
      const ls = couper(pre + t, 72, 2);
      for (const l of ls) {
        out.push(texteSvg(p.x + 8, y, l, 10, `fill="${c}"`));
        y += 12;
      }
    }
  }
  out.push('</svg>');
  return out.join('\n');
}
