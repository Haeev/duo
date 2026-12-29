/**
 * Les règles de l'analyse des quêtes, sur la chronologie au plus tôt (`chronologie.ts`) et l'accès
 * à pied (`acces.ts`). Chaque constat dit la quête, l'étape, ce qui ne va pas, pourquoi, et la
 * correction la plus simple en données. Rien n'est corrigé ici.
 */
import type { Content, PlaceContent } from '../../src/donnees/charger.ts';
import type { DialogueDef } from '../../src/donnees/schemas/dialogue.ts';
import type {
  QuestLineDef,
  QuestStepDef,
  StepCondition,
  StepEffect,
} from '../../src/donnees/schemas/quete.ts';
import type { Effect } from '../../src/donnees/schemas/regles.ts';
import { onceKey } from '../../src/simulation/dialogues/conversation.ts';
import { prerequisites } from '../../src/simulation/quetes/moteur.ts';
import { doneTextProblem } from '../../src/simulation/quetes/valider.ts';
import { doorstepOf } from '../../src/simulation/habitants/planning.ts';
import { areaAt } from '../../src/simulation/lieux/traversee.ts';
import { playerFactKey } from '../../src/simulation/regles/memoire.ts';
import type { Acces } from './acces.ts';
import {
  Chronologie,
  JAMAIS,
  cleEtape,
  cleLieu,
  parcourir,
  type Jour,
  type Offre,
} from './chronologie.ts';
import type { Gravite, Regle, Reglages } from './regles.ts';

export interface Constat {
  readonly regle: Regle;
  readonly gravite: Gravite;
  readonly lieu: string;
  /** Suite et étape visées (`null`: hors des suites, un dialogue ou une scène). */
  readonly quete: string | null;
  readonly etape: string | null;
  /** Autre sujet: `dialogue <id>`, `scène <id>`, `fait <clé>`. */
  readonly sujet: string | null;
  readonly quoi: string;
  readonly pourquoi: string;
  readonly comment: string;
}

const NOMS_SAISONS: Record<string, string> = {
  spring: 'printemps',
  summer: 'été',
  autumn: 'automne',
  winter: 'hiver',
};
const NOMS_OUTILS: Record<string, string> = {
  axe: 'hache',
  spade: 'bêche',
  can: 'arrosoir',
  rod: 'canne',
  net: 'filet',
  hammer: 'marteau',
  camera: 'appareil photo',
};

/** Ce dont les règles ont besoin, calculé une fois. */
export interface Contexte {
  readonly content: Content;
  readonly place: PlaceContent;
  readonly lieu: string;
  readonly reglages: Reglages;
  /** Chronologie au vrai calendrier, puis saisons et météo toujours favorables. */
  readonly a: Chronologie;
  readonly b: Chronologie;
  readonly acces: Acces;
}

/** Fabrique d'un constat à la gravité réglée (principale ou secondaire); `null` si la règle est coupée. */
type Noter = (
  regle: Regle,
  principale: boolean,
  c: Omit<Constat, 'regle' | 'gravite' | 'lieu'>,
) => void;

function saisons(liste: readonly string[]): string {
  return liste.map((x) => NOMS_SAISONS[x] ?? x).join(', ');
}

/** « au printemps et en automne »: les saisons avec leur préposition. */
function enSaisons(liste: readonly string[]): string {
  const dits = Chronologie.SAISONS.filter((x) => liste.includes(x)).map((x) =>
    x === 'spring' ? 'au printemps' : `en ${NOMS_SAISONS[x] ?? x}`,
  );
  return dits.length <= 1
    ? (dits[0] ?? '')
    : `${dits.slice(0, -1).join(', ')} et ${dits.at(-1) ?? ''}`;
}

export function texteJour(a: Chronologie, jour: Jour): string {
  if (jour === JAMAIS) return `jamais (dans l'horizon de ${String(a.horizon)} jours)`;
  return `jour ${String(jour)} (${NOMS_SAISONS[a.saisonDu(jour)] ?? ''})`;
}

function nomObjet(content: Content, id: string): string {
  const def = content.items[id];
  return def === undefined ? `« ${id} »` : `${def.name} (\`${id}\`)`;
}

function nomOutil(kind: string, tier: number): string {
  return `${NOMS_OUTILS[kind] ?? kind}${tier > 0 ? ` de niveau ${String(tier)}` : ''}`;
}

/** Conditions d'une liste « toutes vraies », `all` dépliés (les `any` restent des alternatives). */
function deplier(conditions: readonly StepCondition[]): StepCondition[] {
  return conditions.flatMap((c) => (c.type === 'all' ? deplier(c.conditions) : [c]));
}

/** Objets qu'une étape exige en poche (livrés, tenus, repris), et graines qu'elle sème. */
function objetsExiges(content: Content, step: QuestStepDef): string[] {
  const out = new Set<string>();
  for (const c of deplier(step.done)) {
    if (c.type === 'deliver' || c.type === 'item_in_bag') out.add(c.item);
    if (c.type === 'item_owned' && c.items.length === 1 && c.items[0] !== undefined)
      out.add(c.items[0]);
    if (c.type === 'sown' && c.crop !== undefined) {
      const seed = content.crops[c.crop]?.seed;
      if (seed !== undefined) out.add(seed);
    }
  }
  for (const e of step.onDone) if (e.type === 'take_item') out.add(e.item);
  return [...out];
}

/** Les sources d'un objet en clair, les plus tôt d'abord (au plus `max`). */
function direOffres(ctx: Contexte, item: string, max = 4): string {
  const offres = [...(ctx.a.offres.get(item) ?? [])].sort((x, y) => x.jour - y.jour);
  const vues = new Set<string>();
  const lignes: string[] = [];
  for (const o of offres) {
    if (vues.has(o.via)) continue;
    vues.add(o.via);
    const quand = o.saisons === null ? '' : `, ${enSaisons(o.saisons)}`;
    const outil = o.outil === null ? '' : `, ${nomOutil(o.outil.kind, o.outil.tier)} en main`;
    lignes.push(`${o.via}${quand}${outil} (${texteJour(ctx.a, o.jour)})`);
    if (lignes.length >= max) break;
  }
  if (lignes.length === 0)
    return 'aucune source: ni commerce, ni ressource, culture, pêche, insecte, recette, plan, don ou objet au sol';
  const reste = vues.size < offres.length ? '' : '';
  return lignes.join('; ') + reste;
}

/** Une condition en quelques mots, pour dire ce qui retient une étape. */
function direCondition(ctx: Contexte, c: StepCondition): string {
  switch (c.type) {
    case 'deliver':
      return `remettre ${String(c.count)} ${nomObjet(ctx.content, c.item)} à ${c.villager}`;
    case 'item_in_bag':
      return `avoir ${String(c.count)} ${nomObjet(ctx.content, c.item)} en poche`;
    case 'item_owned':
      return `posséder ${c.items.map((i) => nomObjet(ctx.content, i)).join(' ou ')}`;
    case 'harvested':
      return `récolter ${c.objects.join(', ')}`;
    case 'sown':
      return `semer ${c.crop ?? 'une graine'} dans ${c.objects.join(', ')}`;
    case 'event_is':
      return `l'événement ${c.events.join(' ou ')} (${c.when})`;
    case 'season_is':
      return `la saison ${saisons(c.seasons)}`;
    case 'weather_is':
      return `la météo ${c.weathers.join(', ')}`;
    case 'remembered':
      return `le fait \`${c.key}\`${c.equals === undefined ? '' : ` = ${JSON.stringify(c.equals)}`}`;
    case 'talked':
      return `le dialogue \`${c.dialogue}\`${c.node === undefined ? '' : ` jusqu'au nœud \`${c.node}\``}`;
    case 'scene_seen':
      return `la scène \`${c.scene}\` vue`;
    case 'quest_step':
      return `l'étape \`${c.step ?? '(toute la suite)'}\` de \`${c.quest}\``;
    case 'all':
    case 'any':
    case 'not':
    case 'bag_slots_at_least':
    case 'bond_at_least':
    case 'days_since':
    case 'decision_is':
    case 'fact_at_least':
    case 'instrument_out_of_tune':
    case 'money_at_least':
    case 'need_at_least':
    case 'place_is':
    case 'posture':
    case 'reach':
    case 'time_is':
    case 'together':
    case 'weekday_is':
    case 'wears_piece':
    case 'wears_tag':
      return `la condition \`${c.type}\``;
    default: {
      const jamais: never = c;
      return String(jamais);
    }
  }
}

/** Objets en jeu dans une condition (pour raconter leurs sources). */
function objetsDe(content: Content, c: StepCondition): string[] {
  if (c.type === 'deliver' || c.type === 'item_in_bag') return [c.item];
  if (c.type === 'item_owned') return [...c.items];
  if (c.type === 'sown') {
    const seed = c.crop === undefined ? undefined : content.crops[c.crop]?.seed;
    return seed === undefined ? [] : [seed];
  }
  return [];
}

/** Position d'un point ou d'un objet de la carte. */
function position(place: PlaceContent, id: string): { x: number; y: number } | null {
  const p = place.map.points[id];
  if (p !== undefined) return p;
  const o = place.map.objects.find((x) => x.id === id);
  if (o !== undefined) return { x: o.x, y: o.y };
  // Un bâtiment (poste `indoors`): le pas de sa porte, là où l'habitant rentre et ressort.
  return doorstepOf(place, id);
}

/** Verrous ouverts au jour `jour` (chronologie au vrai calendrier). */
function verrousOuverts(ctx: Contexte, jour: Jour): Set<string> {
  const base = ctx.a.lieux.get(ctx.lieu) ?? JAMAIS;
  const ouverts = new Set<string>();
  for (const [id, lock] of Object.entries(ctx.place.map.locks ?? {}))
    if (ctx.a.quandTous(lock.opens, base, ctx.lieu) <= jour) ouverts.add(id);
  return ouverts;
}

/** Étapes forcément franchies avant chacune (même calcul que `quetes/valider.ts`). */
function avantChaque(line: QuestLineDef): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const plus = new Set<string>();
  for (const chapter of line.chapters) {
    const ouvertes = new Set<string>();
    for (let bouge = true; bouge;) {
      bouge = false;
      chapter.steps.forEach((step, i) => {
        if (ouvertes.has(step.id)) return;
        const besoins = prerequisites(chapter, i);
        if (!besoins.every((id) => ouvertes.has(id))) return;
        const set = new Set(plus);
        for (const id of besoins) for (const b of [id, ...(out.get(id) ?? [])]) set.add(b);
        out.set(step.id, set);
        ouvertes.add(step.id);
        bouge = true;
      });
    }
    for (const s of chapter.steps) plus.add(s.id);
  }
  return out;
}

// ---- règles par étape

function regleObtenable(ctx: Contexte, line: QuestLineDef, step: QuestStepDef, noter: Noter): void {
  const jours = ctx.a.etapes.get(cleEtape(line.id, step.id));
  if (jours === undefined || jours.ouverte === JAMAIS) return;
  for (const item of objetsExiges(ctx.content, step)) {
    if (ctx.a.jourObjet(item) !== JAMAIS || ctx.b.jourObjet(item) !== JAMAIS) continue;
    noter('obtenable', line.kind === 'main', {
      quete: line.id,
      etape: step.id,
      sujet: `objet ${item}`,
      quoi: `l'étape exige ${nomObjet(ctx.content, item)}, qu'aucune source ne donne`,
      pourquoi: `sources examinées: ${direOffres(ctx, item)}`,
      comment:
        "ajouter une source en données: une ligne `sells` à un commerce du lieu, une entrée `loot` d'une ressource posée sur la carte, ou un `give_item` dans une étape ou un dialogue antérieurs",
    });
  }
}

function regleSaison(ctx: Contexte, line: QuestLineDef, step: QuestStepDef, noter: Noter): void {
  const a = ctx.a.etapes.get(cleEtape(line.id, step.id));
  const b = ctx.b.etapes.get(cleEtape(line.id, step.id));
  if (a === undefined || b === undefined || a.ouverte === JAMAIS || b.franchie === JAMAIS) return;
  const localA = a.franchie - a.ouverte;
  const localB = b.franchie - b.ouverte;
  if (a.franchie !== JAMAIS && localA <= localB) return;
  const attente = a.franchie === JAMAIS ? JAMAIS : localA - localB;
  const causes: string[] = [];
  for (const c of deplier(step.done)) {
    const tA = ctx.a.quand(c, a.ouverte, ctx.lieu);
    const tB = ctx.b.quand(c, b.ouverte, ctx.lieu);
    if (tA - a.ouverte <= tB - b.ouverte) continue;
    const objets = objetsDe(ctx.content, c);
    const sources =
      objets.length === 0
        ? ''
        : `; sources: ${objets.map((i) => `${nomObjet(ctx.content, i)}: ${direOffres(ctx, i, 3)}`).join(' | ')}`;
    causes.push(`${direCondition(ctx, c)}, possible au plus tôt ${texteJour(ctx.a, tA)}${sources}`);
  }
  const ouvre = texteJour(ctx.a, a.ouverte);
  noter('saison', line.kind === 'main', {
    quete: line.id,
    etape: step.id,
    sujet: null,
    quoi:
      attente === JAMAIS
        ? `l'étape, ouverte au plus tôt ${ouvre}, ne se franchit jamais dans l'horizon à cause du calendrier`
        : `l'étape, ouverte au plus tôt ${ouvre}, attend ${String(attente)} jour(s) une autre saison (au plus tôt ${texteJour(ctx.a, a.franchie)})`,
    pourquoi:
      causes.length > 0
        ? causes.join('. ')
        : "l'attente vient d'une condition de saison ou de météo",
    comment:
      line.kind === 'main'
        ? "donner à l'étape une source valable à la saison où elle s'ouvre (vente au commerce, ressource sans saison, don d'un habitant), ou demander autre chose"
        : "si l'attente est voulue, ouvrir la suite à la bonne saison (`season_is` dans `requires`); sinon, une source valable à la saison où elle s'ouvre",
  });
}

/**
 * Le jour où l'étape s'ouvre vraiment dépend du rythme des joueurs. Un objet qui ne s'obtient qu'à
 * certaines saisons fait attendre une étape ouverte hors de ces saisons: on dit le pire cas.
 */
function regleSaisonVariable(
  ctx: Contexte,
  line: QuestLineDef,
  step: QuestStepDef,
  noter: Noter,
): void {
  const jours = ctx.a.etapes.get(cleEtape(line.id, step.id));
  if (jours === undefined || jours.ouverte === JAMAIS) return;
  const toutes = Chronologie.SAISONS;
  const saisonnier: { quoi: string; saisons: Set<string> }[] = [];
  for (const item of objetsExiges(ctx.content, step)) {
    const offres = (ctx.b.offres.get(item) ?? []).filter((o) => o.jour !== JAMAIS);
    if (offres.length === 0 || offres.some((o) => o.saisons === null)) continue;
    const s = new Set(offres.flatMap((o) => o.saisons ?? []));
    if (s.size < toutes.length) saisonnier.push({ quoi: nomObjet(ctx.content, item), saisons: s });
  }
  for (const c of deplier(step.done))
    if (c.type === 'sown' && c.crop !== undefined) {
      const crop = ctx.content.crops[c.crop];
      if (crop !== undefined && crop.seasons.length > 0 && crop.seasons.length < toutes.length)
        saisonnier.push({ quoi: `les semis de ${crop.name}`, saisons: new Set(crop.seasons) });
    }
  const duree = ctx.content.settings.clock.seasonDays;
  for (const { quoi, saisons: ok } of saisonnier) {
    // Déjà hors saison au plus tôt: la règle `saison` le dit avec l'attente exacte.
    if (!ok.has(ctx.a.saisonDu(jours.ouverte))) continue;
    let pire = 0;
    let quand = '';
    toutes.forEach((s, i) => {
      if (ok.has(s)) return;
      let n = 1;
      while (!ok.has(toutes[(i + n) % toutes.length] ?? s) && n < toutes.length) n += 1;
      if (n * duree > pire) {
        pire = n * duree;
        quand = enSaisons([s]);
      }
    });
    noter('saison-variable', line.kind === 'main', {
      quete: line.id,
      etape: step.id,
      sujet: null,
      quoi: `l'étape demande ${quoi}, qu'on n'obtient qu'${enSaisons([...ok])}: ouverte ${quand}, elle attendrait jusqu'à ${String(pire)} jours`,
      pourquoi: `au plus tôt elle s'ouvre ${texteJour(ctx.a, jours.ouverte)}, en saison; mais le jour réel dépend du rythme des joueurs`,
      comment:
        "si l'étape peut tomber hors saison, ajouter une source de toute saison (vente au commerce, conserve, don), ou le dire dans l'objectif",
    });
  }
}

function regleOutil(ctx: Contexte, line: QuestLineDef, step: QuestStepDef, noter: Noter): void {
  const jours = ctx.a.etapes.get(cleEtape(line.id, step.id));
  if (jours === undefined || jours.ouverte === JAMAIS) return;
  const besoins: { kind: string; tier: number; pour: string }[] = [];
  for (const c of deplier(step.done)) {
    if (c.type === 'harvested')
      for (const id of c.objects) {
        const r = ctx.content.resources[ctx.a.ressourceDe(ctx.lieu, id) ?? ''];
        if (r?.tool !== null && r !== undefined)
          besoins.push({ kind: r.tool, tier: r.minTier, pour: `récolter ${id} (${r.name})` });
      }
    if (c.type === 'sown')
      besoins.push({ kind: 'spade', tier: 0, pour: `bêcher ${c.objects.join(', ')}` });
  }
  for (const item of objetsExiges(ctx.content, step)) {
    const offres = (ctx.a.offres.get(item) ?? []).filter((o) => o.jour !== JAMAIS);
    if (offres.length === 0 || offres.some((o) => o.outil === null)) continue;
    const meilleure = offres.reduce<Offre | null>(
      (m, o) => (m === null || o.jour < m.jour ? o : m),
      null,
    );
    if (meilleure?.outil !== null && meilleure !== null)
      besoins.push({
        kind: meilleure.outil.kind,
        tier: meilleure.outil.tier,
        pour: `obtenir ${nomObjet(ctx.content, item)} (${meilleure.via})`,
      });
  }
  for (const b of besoins) {
    const jour = ctx.a.jourOutil(b.kind, b.tier);
    if (jour !== JAMAIS && jour <= jours.ouverte) continue;
    noter('outil', line.kind === 'main', {
      quete: line.id,
      etape: step.id,
      sujet: `outil ${b.kind}`,
      quoi:
        jour === JAMAIS
          ? `il faut une ${nomOutil(b.kind, b.tier)} pour ${b.pour}, et aucune ne s'obtient`
          : `il faut une ${nomOutil(b.kind, b.tier)} pour ${b.pour}; elle s'obtient au plus tôt ${texteJour(ctx.a, jour)}, après l'ouverture de l'étape (${texteJour(ctx.a, jours.ouverte)})`,
      pourquoi: `l'outil ne vient d'aucune étape qui précède celle-ci`,
      comment:
        "donner l'outil dans une étape qui précède (`after`) ou le mettre en vente avant; sinon, une ressource à mains nues",
    });
  }
}

/** Les endroits où l'étape se fait vraiment, pour juger le repère. */
function lieuxDeLEtape(ctx: Contexte, step: QuestStepDef): { id: string; x: number; y: number }[] {
  const out: { id: string; x: number; y: number }[] = [];
  for (const c of deplier(step.done)) {
    if (c.type === 'reach') {
      const p = ctx.place.map.points[c.point];
      if (p !== undefined) out.push({ id: c.point, ...p });
    }
    if (c.type === 'harvested' || c.type === 'sown')
      for (const id of c.objects) {
        const p = position(ctx.place, id);
        if (p !== null) out.push({ id, ...p });
      }
  }
  return out;
}

/** Brique visée par un besoin d'étape (dormir, se laver), et le libellé du meuble. */
const BRIQUES_BESOIN: Record<string, { brique: string; nom: string }> = {
  sleep: { brique: 'sleep', nom: 'un lit' },
  hygiene: { brique: 'relieve', nom: 'une pompe ou un baquet' },
};

function regleCible(ctx: Contexte, line: QuestLineDef, step: QuestStepDef, noter: Noter): void {
  const jours = ctx.a.etapes.get(cleEtape(line.id, step.id));
  if (jours === undefined || jours.ouverte === JAMAIS) return;
  const principale = line.kind === 'main';
  const base = { quete: line.id, etape: step.id };
  const ouverts = verrousOuverts(ctx, jours.ouverte);
  const juger = (id: string, quoi: string): void => {
    const p = position(ctx.place, id);
    if (p === null) return;
    const verdict = ctx.acces.juger(p.x, p.y, ouverts);
    if (verdict === 'oui') return;
    const fermes = ctx.acces.verrous().filter((v) => !ouverts.has(v));
    noter('cible', principale, {
      ...base,
      sujet: `cible ${id}`,
      quoi:
        verdict === 'non'
          ? `${quoi} « ${id} » ne s'atteint pas à pied depuis l'arrivée, même tous verrous ouverts`
          : `${quoi} « ${id} » est derrière un verrou encore fermé quand l'étape s'ouvre (${texteJour(ctx.a, jours.ouverte)})`,
      pourquoi:
        verdict === 'non'
          ? `le remplissage depuis le point d'arrivée \`${ctx.place.def.station.arrival}\` (cases du dehors, portes entre pièces) n'y mène pas`
          : `verrous fermés à ce moment: ${fermes.join(', ')}`,
      comment:
        verdict === 'non'
          ? 'déplacer la cible sur une case libre reliée, ou ouvrir le passage dans le plan du lieu'
          : "ouvrir le verrou par une étape qui précède, ou retarder l'étape (`after`) jusqu'à son ouverture",
    });
  };
  const cibles: { id: string; quoi: string }[] = [];
  if (step.target !== null && 'point' in step.target)
    cibles.push({ id: step.target.point, quoi: 'le repère' });
  for (const { target } of step.objectives ?? [])
    if (target !== undefined && target !== null && 'point' in target)
      cibles.push({ id: target.point, quoi: "le repère d'une ligne d'objectif" });
  for (const c of deplier(step.done)) {
    if (c.type === 'reach') cibles.push({ id: c.point, quoi: 'le point à atteindre' });
    if (c.type === 'harvested' || c.type === 'sown')
      for (const id of c.objects) {
        cibles.push({ id, quoi: "l'objet" });
        const o = ctx.place.map.objects.find((x) => x.id === id);
        if (o === undefined) {
          noter('cible', principale, {
            ...base,
            sujet: `cible ${id}`,
            quoi: `l'objet « ${id} » n'est pas sur la carte du lieu`,
            pourquoi: 'la condition le cite, la carte (intérieurs compris) ne le pose pas',
            comment: "poser l'objet dans le plan du lieu, ou corriger son identifiant",
          });
          continue;
        }
        const present = ctx.a.quandTous(o.when ?? [], jours.ouverte, ctx.lieu);
        if (present === JAMAIS)
          noter('cible', principale, {
            ...base,
            sujet: `cible ${id}`,
            quoi: `l'objet « ${id} » n'est jamais présent quand l'étape s'ouvre (son \`when\` ne devient pas vrai)`,
            pourquoi: `conditions de présence: ${(o.when ?? []).map((x) => direCondition(ctx, x)).join(', ')}`,
            comment:
              "corriger le `when` de l'objet dans le plan, ou le faire paraître par l'étape qui précède",
          });
      }
  }
  const vues = new Set<string>();
  for (const c of cibles) {
    if (vues.has(c.id)) continue;
    vues.add(c.id);
    juger(c.id, c.quoi);
  }
  // Le repère mène-t-il où l'étape se fait ?
  const repere = step.target;
  if (repere === null) return;
  if ('point' in repere) {
    const r = ctx.place.map.points[repere.point];
    if (r === undefined) return;
    const { distance, meuble } = ctx.reglages.repere;
    const endroits = lieuxDeLEtape(ctx, step);
    const loin = (p: { x: number; y: number }): number => Math.hypot(p.x - r.x, p.y - r.y);
    if (endroits.length > 0 && endroits.every((e) => loin(e) > distance)) {
      const proche = endroits.reduce((m, e) => (loin(e) < loin(m) ? e : m));
      noter('cible', principale, {
        ...base,
        sujet: `repère ${repere.point}`,
        quoi: `le repère « ${repere.point} » est à ${String(Math.round(loin(proche)))} m de l'endroit où l'étape se fait (« ${proche.id} »)`,
        pourquoi: `le coup d'œil mène au repère; la condition se remplit à « ${proche.id} »`,
        comment: `viser « ${proche.id} » (ou un point à côté) dans \`target\``,
      });
    }
    const besoins = deplier(step.done).flatMap((c) =>
      c.type === 'need_at_least' && BRIQUES_BESOIN[c.need] !== undefined ? [c] : [],
    );
    if (besoins.length > 0) {
      // Meubles de la carte, et ceux posés d'office chez le joueur (`furnished` des logements).
      const meubles = [
        ...ctx.place.map.objects.map((o) => ({ id: o.id, type: o.type, x: o.x, y: o.y })),
        ...Object.values(ctx.place.housings).flatMap((h) =>
          (h.furnished ?? []).map((f) => ({
            id: `${h.id}:${f.prop}`,
            type: f.prop,
            x: f.x,
            y: f.y,
          })),
        ),
      ];
      const zone = areaAt(ctx.place, r.x, r.y);
      let proche: { id: string; d: number; nom: string; need: string; value: number } | null = null;
      let bon = false;
      for (const c of besoins) {
        const vise = BRIQUES_BESOIN[c.need];
        if (vise === undefined) continue;
        for (const m of meubles) {
          const sert = ctx.content.props[m.type]?.bricks.some(
            (b) => b.brick === vise.brique && (b.brick !== 'relieve' || b.need === c.need),
          );
          if (sert !== true) continue;
          // Hors de la pièce du repère, la distance ne dit rien (les intérieurs sont rangés à part).
          const d = areaAt(ctx.place, m.x, m.y) === zone ? loin(m) : Number.POSITIVE_INFINITY;
          if (d <= meuble) bon = true;
          if (proche === null || d < proche.d)
            proche = { id: m.id, d, nom: vise.nom, need: c.need, value: c.value };
        }
      }
      if (!bon) {
        const premier = besoins[0];
        noter('cible', principale, {
          ...base,
          sujet: `repère ${repere.point}`,
          quoi: `l'étape demande ${besoins.map((c) => `${c.need} à ${String(c.value)}`).join(' et ')}; le repère « ${repere.point} » n'est à moins de ${String(meuble)} m d'aucun meuble qui le donne`,
          pourquoi:
            proche === null
              ? `aucun meuble du lieu ne remplit ${premier?.need ?? ''}`
              : proche.d === Number.POSITIVE_INFINITY
                ? `aucun ${proche.nom.replace(/^un(e)? /, '')} dans la pièce du repère (le plus proche ailleurs: « ${proche.id} »)`
                : `le plus proche, « ${proche.id} », est à ${String(Math.round(proche.d))} m`,
          comment: `viser le meuble où l'on remplit le besoin (un point à côté de « ${proche?.id ?? '?'} ») et le nommer dans l'objectif`,
        });
      }
    }
  } else {
    const parles = new Set<string>();
    for (const c of deplier(step.done)) {
      if (c.type === 'deliver') parles.add(c.villager);
      if (c.type === 'talked') {
        const d = ctx.place.dialogues.find((x) => x.id === c.dialogue);
        if (d !== undefined) parles.add(d.villager);
      }
    }
    if (parles.size > 0 && !parles.has(repere.villager))
      noter('cible', principale, {
        ...base,
        sujet: `repère ${repere.villager}`,
        quoi: `le repère vise ${repere.villager}, mais l'étape se fait avec ${[...parles].join(', ')}`,
        pourquoi:
          "le coup d'œil mène à l'habitant du repère, pas à celui à qui l'étape demande de parler",
        comment: `viser ${[...parles][0] ?? ''} dans \`target\``,
      });
  }
}

/** Les endroits d'un habitant au fil de sa journée (planning, ou `stands` sans vie). */
function endroitsHabitant(ctx: Contexte, id: string): { x: number; y: number; nom: string }[] {
  const h = ctx.place.villagers.find((v) => v.id === id);
  if (h === undefined) return [];
  const out: { x: number; y: number; nom: string }[] = [];
  const ajouter = (ref: string): void => {
    const p = position(ctx.place, ref);
    if (p !== null) out.push({ ...p, nom: ref });
  };
  if (h.life === undefined) ajouter(h.stands);
  else
    for (const e of h.life.schedule) {
      const at = e.at;
      ajouter(
        'point' in at
          ? at.point
          : 'seat' in at
            ? at.seat
            : 'bed' in at
              ? at.bed
              : 'indoors' in at
                ? at.indoors
                : at.object,
      );
    }
  return out;
}

function regleHabitant(ctx: Contexte, line: QuestLineDef, step: QuestStepDef, noter: Noter): void {
  const jours = ctx.a.etapes.get(cleEtape(line.id, step.id));
  if (jours === undefined || jours.ouverte === JAMAIS) return;
  const principale = line.kind === 'main';
  const base = { quete: line.id, etape: step.id };
  const habitants = new Set<string>();
  const dialogues: { id: string; node: string | undefined }[] = [];
  if (step.target !== null && 'villager' in step.target) habitants.add(step.target.villager);
  for (const { target } of step.objectives ?? [])
    if (target !== undefined && target !== null && 'villager' in target)
      habitants.add(target.villager);
  for (const c of deplier(step.done)) {
    if (c.type === 'deliver') habitants.add(c.villager);
    if (c.type === 'talked') {
      dialogues.push({ id: c.dialogue, node: c.node });
      const d = ctx.place.dialogues.find((x) => x.id === c.dialogue);
      if (d !== undefined) habitants.add(d.villager);
    }
  }
  const tous = new Set(ctx.acces.verrous());
  for (const id of habitants) {
    const arrive = ctx.a.habitants.get(cleLieu(ctx.lieu, id)) ?? JAMAIS;
    if (arrive === JAMAIS) {
      noter('habitant', principale, {
        ...base,
        sujet: `habitant ${id}`,
        quoi: `${id} n'arrive jamais au lieu`,
        pourquoi: "ses conditions d'arrivée (`life.arrives`) ne deviennent jamais vraies",
        comment:
          "corriger `arrives`, ou le faire arriver par l'effet `villager_arrives` d'une étape qui précède",
      });
      continue;
    }
    const endroits = endroitsHabitant(ctx, id);
    if (endroits.length > 0 && !endroits.some((e) => ctx.acces.atteint(e.x, e.y, tous, true)))
      noter('habitant', principale, {
        ...base,
        sujet: `habitant ${id}`,
        quoi: `${id} ne se tient jamais à un endroit atteignable à pied`,
        pourquoi: `endroits de son planning: ${[...new Set(endroits.map((e) => e.nom))].join(', ')}`,
        comment: 'déplacer une ligne de son planning sur un point relié au bourg',
      });
  }
  for (const { id, node } of dialogues) {
    const d = ctx.place.dialogues.find((x) => x.id === id);
    if (d === undefined) continue;
    const noeuds = ctx.a.dialogues.get(cleLieu(ctx.lieu, id));
    const jour = noeuds?.get(node ?? '$debut') ?? JAMAIS;
    const masque = ctx.place.dialogues.find(
      (x) =>
        x.villager === d.villager &&
        x.priority > d.priority &&
        x.once === null &&
        x.when.length === 0,
    );
    if (masque !== undefined)
      noter('habitant', principale, {
        ...base,
        sujet: `dialogue ${id}`,
        quoi: `le dialogue \`${id}\` ne se joue jamais: \`${masque.id}\` passe toujours avant lui`,
        pourquoi: `\`${masque.id}\` est plus prioritaire (${String(masque.priority)} contre ${String(d.priority)}), sans condition et rejouable`,
        comment: `donner à \`${id}\` une priorité plus haute que ${String(masque.priority)}, ou une condition à \`${masque.id}\``,
      });
    if (
      jour !== JAMAIS ||
      ctx.b.dialogues.get(cleLieu(ctx.lieu, id))?.get(node ?? '$debut') !== JAMAIS
    )
      continue;
    const debut = noeuds?.get('$debut') ?? JAMAIS;
    const bloque = d.when.filter(
      (c) => ctx.a.quand(c, ctx.a.lieux.get(ctx.lieu) ?? 1, ctx.lieu) === JAMAIS,
    );
    noter('habitant', principale, {
      ...base,
      sujet: `dialogue ${id}`,
      quoi:
        debut === JAMAIS
          ? `le dialogue \`${id}\` ne s'ouvre jamais`
          : `aucun chemin du dialogue \`${id}\` ne mène au nœud \`${node ?? ''}\``,
      pourquoi:
        debut === JAMAIS
          ? bloque.length > 0
            ? `conditions jamais vraies: ${bloque.map((c) => direCondition(ctx, c)).join(', ')}`
            : `${d.villager} n'est pas là quand ses conditions le sont`
          : 'les options ou aiguillages qui y mènent ont des conditions jamais vraies',
      comment: 'corriger le `when` du dialogue ou de ses options, ou le nœud attendu par `talked`',
    });
  }
}

function regleADeux(ctx: Contexte, line: QuestLineDef, step: QuestStepDef, noter: Noter): void {
  const raisons: string[] = [];
  if (step.together) raisons.push('`together`');
  for (const c of deplier(step.done)) {
    if ((c.type === 'reach' || c.type === 'posture') && c.who === 'both')
      raisons.push(`\`${c.type}\` des deux`);
    if (c.type === 'scene_seen' && ctx.place.scenes[c.scene]?.together === true)
      raisons.push(`scène à deux \`${c.scene}\``);
    if (c.type === 'decision_is') raisons.push(`décision à deux \`${c.decision}\``);
  }
  if (raisons.length === 0) return;
  noter('a-deux', line.kind === 'main', {
    quete: line.id,
    etape: step.id,
    sujet: null,
    quoi: `« ${step.objective} »`,
    pourquoi: raisons.join(', '),
    comment: "relire: l'objectif dit-il qu'il faut être deux, et où se retrouver ?",
  });
}

// ---- avis

function regleAvisMuet(line: QuestLineDef, step: QuestStepDef, noter: Noter): void {
  const probleme = doneTextProblem(step);
  if (probleme === null) return;
  noter('avis-muet', line.kind === 'main', {
    quete: line.id,
    etape: step.id,
    sujet: null,
    quoi: probleme,
    pourquoi: `« ${step.objective} » une fois fait, l'avis « Étape franchie » n'a rien à dire`,
    comment:
      'écrire `doneText`: un fait du monde, au passé, 51 signes au plus avec un deux-points (60 sans), sans « tu »',
  });
}

// ---- dons

/** Ce qu'un joueur a sûrement sur lui à un moment: cases de sac assurées, objets gardés. */
interface Poches {
  readonly sac: number;
  /** Objets d'histoire et outils reçus avant (ni vendus ni jetés), moins ce qui a été repris. */
  readonly tenus: ReadonlyMap<string, number>;
}

interface SourceDons {
  readonly quoi: string;
  readonly effets: readonly StepEffect[];
  /** Joué une fois pour le duo (étape, scène, dialogue `once: duo`): ce qui va à « qui agit » ne va qu'à un. */
  readonly unSeul: boolean;
  readonly poches: Poches;
  readonly quete: string | null;
  readonly etape: string | null;
  readonly principale: boolean;
}

const VIDES: Poches = { sac: 0, tenus: new Map() };

/** L'objet reste-t-il sûrement dans les poches (objet d'histoire, outil) ? */
function garde(ctx: Contexte, item: string): boolean {
  const def = ctx.content.items[item];
  return def !== undefined && (def.story === true || def.tool !== null);
}

function sacDe(step: QuestStepDef | undefined): number {
  return Math.max(
    0,
    ...deplier(step?.done ?? []).map((c) => (c.type === 'bag_slots_at_least' ? c.slots : 0)),
  );
}

/** Poches de celui qui agit à l'ouverture et au passage de chaque étape d'une suite. */
function pochesDesEtapes(
  ctx: Contexte,
  line: QuestLineDef,
): Map<string, { ouverture: Poches; passage: Poches }> {
  const avant = avantChaque(line);
  const pas = line.chapters.flatMap((ch) => ch.steps);
  const out = new Map<string, { ouverture: Poches; passage: Poches }>();
  const bouger = (tenus: Map<string, number>, item: string, n: number): void => {
    if (!garde(ctx, item)) return;
    const reste = (tenus.get(item) ?? 0) + n;
    if (reste > 0) tenus.set(item, reste);
    else tenus.delete(item);
  };
  const appliquer = (
    tenus: Map<string, number>,
    step: QuestStepDef,
    moment: 'ouverture' | 'passage',
  ): void => {
    if (moment === 'passage')
      for (const c of deplier(step.done)) if (c.type === 'deliver') bouger(tenus, c.item, -c.count);
    for (const e of moment === 'ouverture' ? step.onStart : step.onDone) {
      if (e.type === 'give_item') bouger(tenus, e.item, e.count);
      if (e.type === 'take_item') bouger(tenus, e.item, -e.count);
    }
  };
  for (const step of pas) {
    let sac = 0;
    const tenus = new Map<string, number>();
    for (const autre of pas) {
      if (avant.get(step.id)?.has(autre.id) !== true) continue;
      sac = Math.max(sac, sacDe(autre));
      appliquer(tenus, autre, 'ouverture');
      appliquer(tenus, autre, 'passage');
    }
    const ouverture = { sac, tenus: new Map(tenus) };
    appliquer(tenus, step, 'ouverture');
    appliquer(tenus, step, 'passage');
    out.set(step.id, { ouverture, passage: { sac: Math.max(sac, sacDe(step)), tenus } });
  }
  return out;
}

function sourcesDeDons(
  ctx: Contexte,
  filtre: string | null,
  lus: ReadonlySet<string>,
): SourceDons[] {
  const out: SourceDons[] = [];
  const poches = new Map<string, Map<string, { ouverture: Poches; passage: Poches }>>();
  for (const line of Object.values(ctx.place.quests)) {
    const parEtape = pochesDesEtapes(ctx, line);
    poches.set(line.id, parEtape);
    if (filtre !== null && line.id !== filtre) continue;
    for (const step of line.chapters.flatMap((ch) => ch.steps)) {
      const p = parEtape.get(step.id);
      for (const [moment, effets, ici] of [
        ['ouverture', step.onStart, p?.ouverture ?? VIDES],
        ['passage', step.onDone, p?.passage ?? VIDES],
      ] as const)
        out.push({
          quoi: `${moment} de l'étape`,
          effets,
          unSeul: true,
          poches: ici,
          quete: line.id,
          etape: step.id,
          principale: line.kind === 'main',
        });
    }
  }
  for (const d of ctx.place.dialogues) {
    const sacQuand = Math.max(
      0,
      ...deplier(d.when).map((c) => (c.type === 'bag_slots_at_least' ? c.slots : 0)),
    );
    for (const [id, n] of Object.entries(d.nodes)) {
      const groupes =
        n.kind === 'effects'
          ? [{ quoi: `nœud \`${id}\``, effets: n.effects }]
          : n.kind === 'choice'
            ? n.options.map((o) => ({
                quoi: `option \`${o.id}\` du nœud \`${id}\``,
                effets: o.effects,
              }))
            : [];
      for (const g of groupes) {
        if (!g.effets.some((e) => e.type === 'give_item')) continue;
        // Le dialogue se joue pendant l'étape qui en dépend: on prend les poches de son ouverture.
        const dons = new Set<string>();
        for (const e of g.effets) {
          const k = cleDon(e, lus);
          if (k !== null) dons.add(k);
        }
        const depend = etapeQuiDepend(ctx, d, dons);
        if (filtre !== null && depend?.line.id !== filtre) continue;
        const ici =
          depend === null
            ? VIDES
            : (poches.get(depend.line.id)?.get(depend.step.id)?.ouverture ?? VIDES);
        out.push({
          quoi: `dialogue \`${d.id}\`, ${g.quoi}`,
          effets: g.effets,
          unSeul: d.once === 'duo',
          poches: { sac: Math.max(sacQuand, ici.sac), tenus: ici.tenus },
          quete: depend?.line.id ?? null,
          etape: depend?.step.id ?? null,
          principale: depend?.line.kind === 'main',
        });
      }
    }
  }
  if (filtre !== null) return out;
  for (const s of Object.values(ctx.place.scenes))
    s.beats.forEach((beat, i) => {
      if (beat.do === 'effects')
        out.push({
          quoi: `scène \`${s.id}\`, temps ${String(i)}`,
          effets: beat.effects,
          unSeul: true,
          poches: VIDES,
          quete: null,
          etape: null,
          principale: false,
        });
    });
  return out;
}

/** Un autre don du même objet qui va à chacun (`to: duo`, ou dialogue qui n'est pas `once: duo`). */
function donneAChacun(ctx: Contexte, item: string, sauf: readonly StepEffect[]): boolean {
  let trouve = false;
  for (const d of ctx.place.dialogues) {
    if (d.once === 'duo') continue;
    for (const n of Object.values(d.nodes)) {
      const groupes =
        n.kind === 'effects'
          ? [n.effects]
          : n.kind === 'choice'
            ? n.options.map((o) => o.effects)
            : [];
      for (const effets of groupes)
        if (effets !== sauf && effets.some((e) => e.type === 'give_item' && e.item === item))
          trouve = true;
    }
  }
  parcourir([ctx.place.quests, ctx.place.scenes], (node) => {
    if (node.type === 'give_item' && node.item === item && node.to === 'duo') trouve = true;
  });
  return trouve;
}

function cases(ctx: Contexte, objets: ReadonlyMap<string, number>): number {
  let n = 0;
  for (const [item, count] of objets) n += Math.ceil(count / (ctx.content.items[item]?.stack ?? 1));
  return n;
}

function reglePlace(
  ctx: Contexte,
  filtre: string | null,
  lus: ReadonlySet<string>,
  noter: Noter,
): void {
  const barre = ctx.content.bags.toolbarSlots;
  for (const s of sourcesDeDons(ctx, filtre, lus)) {
    const dons = s.effets.filter((e) => e.type === 'give_item');
    if (dons.length === 0) continue;
    // Celui qui agit reçoit tout (ses dons et ceux faits à chacun): c'est le pire cas.
    const recus = new Map<string, number>();
    for (const e of dons) recus.set(e.item, (recus.get(e.item) ?? 0) + e.count);
    const besoin = cases(ctx, recus);
    const tenus = cases(ctx, s.poches.tenus);
    const libre = barre + s.poches.sac - tenus;
    if (besoin > libre) {
      const dits = [...s.poches.tenus].map(([i, n]) => `${String(n)} ${nomObjet(ctx.content, i)}`);
      noter('place', s.principale, {
        quete: s.quete,
        etape: s.etape,
        sujet: s.quoi,
        quoi: `${s.quoi} donne ${String(besoin)} case(s) d'objets d'un coup (${[...recus].map(([i, n]) => `${String(n)} ${nomObjet(ctx.content, i)}`).join(', ')})`,
        pourquoi: `à ce moment, les poches n'ont sûrement que ${String(libre)} case(s) libre(s): barre de ${String(barre)}${s.poches.sac > 0 ? `, sac de ${String(s.poches.sac)}` : ', aucun sac assuré'}${tenus > 0 ? `, moins ${String(tenus)} prise(s) par ce qu'on garde forcément (${dits.join(', ')})` : ''}`,
        comment:
          "étaler les dons sur deux moments, exiger un sac avant (`bag_slots_at_least`), ou reprendre un objet d'histoire devenu inutile (`take_item`)",
      });
    }
    if (!s.unSeul) continue;
    for (const e of dons) {
      if (e.to === 'duo') continue;
      const def = ctx.content.items[e.item];
      const outil = def?.tool !== null && def?.tool !== undefined;
      if (!outil && def?.bag === undefined && def?.instrument === undefined) continue;
      if (donneAChacun(ctx, e.item, s.effets)) continue;
      noter('place', s.principale, {
        quete: s.quete,
        etape: s.etape,
        sujet: s.quoi,
        quoi: `${s.quoi} donne ${nomObjet(ctx.content, e.item)} à celui qui agit seulement`,
        pourquoi:
          "ce don ne se joue qu'une fois pour le duo: l'autre joueur n'en reçoit jamais, et aucune autre donnée ne lui en donne",
        comment: 'ajouter `"to": "duo"` au `give_item` pour que chacun reçoive le sien',
      });
    }
  }
}

// ---- faits

interface Lecture {
  readonly cle: string;
  readonly equals: unknown;
  readonly ou: string;
  readonly quete: string | null;
  readonly principale: boolean;
}

/** Toutes les conditions de faits lues par les données du lieu, avec l'endroit qui les lit. */
function lectures(ctx: Contexte): Lecture[] {
  const out: Lecture[] = [];
  const relever = (
    racine: unknown,
    ou: string,
    quete: string | null,
    principale: boolean,
  ): void => {
    parcourir(racine, (node) => {
      const t = node.type;
      if (
        (t !== 'remembered' && t !== 'days_since' && t !== 'fact_at_least') ||
        typeof node.key !== 'string'
      )
        return;
      const cle = node.of === undefined ? node.key : playerFactKey(node.key, 0);
      out.push({
        cle,
        equals: t === 'remembered' ? node.equals : undefined,
        ou,
        quete,
        principale,
      });
    });
  };
  for (const line of Object.values(ctx.place.quests))
    relever([line.requires, line.chapters], `suite ${line.id}`, line.id, line.kind === 'main');
  for (const d of ctx.place.dialogues) relever(d, `dialogue ${d.id}`, null, false);
  for (const s of Object.values(ctx.place.scenes)) relever(s, `scène ${s.id}`, null, false);
  relever([ctx.place.map.objects, ctx.place.map.locks, ctx.place.map.doors], 'carte', null, false);
  for (const s of Object.values(ctx.place.shops)) relever(s, `commerce ${s.id}`, null, false);
  for (const h of ctx.place.villagers) relever(h.life, `habitant ${h.id}`, null, false);
  relever(ctx.content.time.events[ctx.lieu] ?? [], 'calendrier', null, false);
  relever(ctx.place.housings, 'logements', null, false);
  relever(ctx.place.orders, 'guichet', null, false);
  relever(ctx.place.vehicles, 'véhicules', null, false);
  return out;
}

function regleFaits(ctx: Contexte, filtre: string | null, noter: Noter): void {
  const vus = new Set<string>();
  for (const l of lectures(ctx)) {
    if (filtre !== null && l.quete !== filtre) continue;
    if (!ctx.a.familleControlee(l.cle) || ctx.a.ecritsQuelquePart.has(l.cle)) continue;
    const valeurs = ctx.a.faits.get(l.cle);
    const cle = `${l.ou}|${l.cle}|${JSON.stringify(l.equals)}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    if (valeurs === undefined && ctx.a.faitsJamaisEcrits.has(l.cle)) {
      noter('fait-orphelin', l.principale, {
        quete: l.quete,
        etape: null,
        sujet: `fait ${l.cle}`,
        quoi: `${l.ou} lit le fait \`${l.cle}\`, que les données écrivent mais jamais dans l'horizon`,
        pourquoi: `la source du fait (effet, dialogue, logement) n'est jamais atteinte en ${String(ctx.reglages.horizon.jours)} jours`,
        comment: 'remonter à la source: un objet sans source, un lieu ou une étape jamais atteints',
      });
      continue;
    }
    if (valeurs === undefined) {
      noter('fait-orphelin', l.principale, {
        quete: l.quete,
        etape: null,
        sujet: `fait ${l.cle}`,
        quoi: `${l.ou} lit le fait \`${l.cle}\`, qu'aucune donnée n'écrit`,
        pourquoi:
          'aucun effet `remember` ou `bump`, ni fait du moteur (dialogue, scène, commerce, logement, calendrier) ne porte cette clé',
        comment: "corriger la clé (faute de frappe ?) ou ajouter l'effet `remember` qui l'écrit",
      });
      continue;
    }
    if (
      l.equals !== undefined &&
      !ctx.a.compteurs.has(l.cle) &&
      (typeof l.equals === 'string' ||
        typeof l.equals === 'number' ||
        typeof l.equals === 'boolean') &&
      ctx.a.jourFait(l.cle, l.equals) === JAMAIS &&
      ctx.b.jourFait(l.cle, l.equals) === JAMAIS
    ) {
      const ecrites = [...valeurs.keys()].filter((k) => k !== '*');
      noter('fait-orphelin', l.principale, {
        quete: l.quete,
        etape: null,
        sujet: `fait ${l.cle}`,
        quoi: `${l.ou} attend \`${l.cle}\` = ${JSON.stringify(l.equals)}, valeur qu'aucune donnée n'écrit`,
        pourquoi: `valeurs écrites: ${ecrites.join(', ') || '(aucune)'}`,
        comment: 'aligner la valeur attendue sur une valeur écrite, ou écrire celle-ci',
      });
    }
  }
}

function regleSorties(ctx: Contexte, line: QuestLineDef, noter: Noter): void {
  const principale = line.kind === 'main';
  const ouverte = ctx.a.quetes.get(line.id) ?? JAMAIS;
  if ((ctx.a.lieux.get(ctx.lieu) ?? JAMAIS) === JAMAIS) return;
  if (ouverte === JAMAIS && ctx.b.quetes.get(line.id) === JAMAIS) {
    const bloque = line.requires.filter(
      (c) => ctx.b.quand(c, ctx.b.lieux.get(ctx.lieu) ?? 1, ctx.lieu) === JAMAIS,
    );
    noter('fait-orphelin', principale, {
      quete: line.id,
      etape: null,
      sujet: null,
      quoi: "la suite ne s'ouvre jamais",
      pourquoi:
        bloque.length > 0
          ? `\`requires\` jamais vrais: ${bloque.map((c) => direCondition(ctx, c)).join(', ')}; aucun \`open_quest\` atteint ne l'ouvre`
          : "aucun `open_quest` atteint ne l'ouvre",
      comment: 'corriger `requires`, ou ouvrir la suite par `open_quest` depuis une étape atteinte',
    });
    return;
  }
  for (const chapter of line.chapters)
    for (const step of chapter.steps) {
      const a = ctx.a.etapes.get(cleEtape(line.id, step.id));
      const b = ctx.b.etapes.get(cleEtape(line.id, step.id));
      if (
        a === undefined ||
        a.ouverte === JAMAIS ||
        a.franchie !== JAMAIS ||
        b?.franchie !== JAMAIS
      )
        continue;
      const bloque = deplier(step.done).filter(
        (c) => ctx.a.quand(c, a.ouverte, ctx.lieu) === JAMAIS,
      );
      noter('fait-orphelin', principale, {
        quete: line.id,
        etape: step.id,
        sujet: null,
        quoi: "l'étape s'ouvre mais aucune sortie n'est satisfiable: l'histoire s'arrête là",
        pourquoi: `conditions jamais vraies: ${bloque.map((c) => direCondition(ctx, c)).join(', ') || '(ensemble seulement)'}`,
        comment:
          'remonter à la source de chaque condition citée (règles `obtenable`, `habitant`, `cible` de la même étape)',
      });
    }
}

// ---- porte fermée

/** Ce qu'un effet donne de durable, en clé de famille (même objet, même fait, même sac). */
function cleDon(e: Effect, lus: ReadonlySet<string>): string | null {
  switch (e.type) {
    case 'give_item':
      return `objet ${e.item}`;
    case 'give_bag':
      return `sac ${e.bag}`;
    case 'give_recipe':
      return `recette ${e.recipe}`;
    case 'give_plan':
      return `plan ${e.plan}`;
    case 'give_piece':
      return `tenue ${e.piece}`;
    case 'give_entry':
      return `carnet ${e.entry}`;
    case 'adopt_animal':
      return `bête ${e.name}`;
    case 'remember':
    case 'bump': {
      const cle = e.of === 'actor' ? playerFactKey(e.key, 0) : e.key;
      return lus.has(cle) ? `fait ${e.key}` : null;
    }
    // Rien de durable qu'une autre donnée devrait redonner.
    case 'change_bond':
    case 'change_need':
    case 'choose':
    case 'give_money':
    case 'open_shop':
    case 'reveal_look':
    case 'take_item':
    case 'take_money':
    case 'tune_instrument':
      return null;
    default: {
      const jamais: never = e;
      return String(jamais);
    }
  }
}

interface Chemin {
  readonly dons: Set<string>;
  /** Dernier choix fait (option), ou refus d'échange suivi. */
  readonly sortie: string;
  /** Nœuds traversés. */
  readonly noeuds: ReadonlySet<string>;
}

function chemins(d: DialogueDef, lus: ReadonlySet<string>): Chemin[] {
  const out: Chemin[] = [];
  const marcher = (
    id: string | null,
    dons: Set<string>,
    sortie: string,
    vus: Set<string>,
  ): void => {
    if (out.length > 2000) return;
    if (id === null) {
      out.push({ dons, sortie, noeuds: vus });
      return;
    }
    const n = d.nodes[id];
    if (n === undefined || vus.has(id)) return;
    const suite = new Set(vus).add(id);
    const plus = (effets: readonly Effect[]): Set<string> => {
      const s = new Set(dons);
      for (const e of effets) {
        const k = cleDon(e, lus);
        if (k !== null) s.add(k);
      }
      return s;
    };
    switch (n.kind) {
      case 'line':
        marcher(n.next, dons, sortie, suite);
        return;
      case 'choice':
        for (const o of n.options)
          marcher(
            o.next,
            plus(o.effects),
            `option « ${o.text} » (\`${o.id}\`, nœud \`${id}\`)`,
            suite,
          );
        return;
      case 'branch':
        for (const c of n.cases) marcher(c.next, dons, sortie, suite);
        marcher(n.otherwise, dons, sortie, suite);
        return;
      case 'effects':
        marcher(n.next, plus(n.effects), sortie, suite);
        if (n.otherwise !== undefined)
          marcher(n.otherwise, dons, `refus d'échange du nœud \`${id}\` (\`otherwise\`)`, suite);
        return;
    }
  };
  marcher(d.start, new Set(), 'le fil du dialogue', new Set());
  return out;
}

/** Une autre donnée donne-t-elle la même chose (rattrapage) ? */
function rattrapage(ctx: Contexte, d: DialogueDef, don: string, lus: ReadonlySet<string>): boolean {
  // Un objet qui s'obtient autrement (commerce, ressource, recette...) n'est pas perdu.
  if (don.startsWith('objet ')) {
    const item = don.slice('objet '.length);
    const ici = `dialogue ${d.id} (`;
    if ((ctx.a.offres.get(item) ?? []).some((o) => o.jour !== JAMAIS && !o.via.includes(ici)))
      return true;
  }
  let trouve = false;
  const voir = (effets: readonly Effect[]): void => {
    for (const e of effets) if (cleDon(e, lus) === don) trouve = true;
  };
  for (const autre of ctx.place.dialogues) {
    if (autre.id === d.id) continue;
    for (const n of Object.values(autre.nodes)) {
      if (n.kind === 'effects') voir(n.effects);
      if (n.kind === 'choice') for (const o of n.options) voir(o.effects);
    }
  }
  parcourir([ctx.place.quests, ctx.place.scenes, ctx.place.orders, ctx.place.vehicles], (node) => {
    if (typeof node.type === 'string' && cleDon(node as Effect, lus) === don) trouve = true;
  });
  return trouve;
}

/** La première étape qui dépend de ce dialogue (le cite, ou lit un fait qu'il écrit). */
function etapeQuiDepend(
  ctx: Contexte,
  d: DialogueDef,
  dons: ReadonlySet<string>,
): { line: QuestLineDef; step: QuestStepDef } | null {
  const cles = new Set([onceKey(ctx.lieu, d, 0), onceKey(ctx.lieu, d, 1)]);
  for (const line of Object.values(ctx.place.quests))
    for (const chapter of line.chapters)
      for (const step of chapter.steps) {
        const vu = { oui: false };
        parcourir(step.done, (node) => {
          if (node.type === 'talked' && node.dialogue === d.id) vu.oui = true;
          if (node.type === 'remembered' && typeof node.key === 'string') {
            const cle = node.of === undefined ? node.key : playerFactKey(node.key, 0);
            if (cles.has(cle) || dons.has(`fait ${node.key}`)) vu.oui = true;
          }
          if (
            (node.type === 'item_in_bag' || node.type === 'deliver') &&
            dons.has(`objet ${String(node.item)}`)
          )
            vu.oui = true;
        });
        if (vu.oui) return { line, step };
      }
  return null;
}

function reglePorteFermee(
  ctx: Contexte,
  filtre: string | null,
  lus: ReadonlySet<string>,
  noter: Noter,
): void {
  for (const d of ctx.place.dialogues) {
    if (d.once === null) continue;
    const tous = chemins(d, lus);
    const consomme = `\`once: ${d.once}\`: allé au bout, il ne se rejoue plus${d.once === 'player' ? ' pour ce joueur' : ''}`;
    // Une étape attend un nœud précis de ce dialogue: une fin qui l'évite la laisse sans issue.
    for (const line of Object.values(ctx.place.quests)) {
      if (filtre !== null && line.id !== filtre) continue;
      for (const step of line.chapters.flatMap((ch) => ch.steps))
        for (const c of deplier(step.done)) {
          if (c.type !== 'talked' || c.dialogue !== d.id || c.node === undefined) continue;
          const noeud = c.node;
          const sorties = new Set(tous.filter((x) => !x.noeuds.has(noeud)).map((x) => x.sortie));
          for (const sortie of sorties)
            noter('porte-fermee', line.kind === 'main', {
              quete: line.id,
              etape: step.id,
              sujet: `dialogue ${d.id}`,
              quoi: `dans \`${d.id}\` (${d.villager}), la sortie par ${sortie} finit le dialogue sans passer par le nœud \`${noeud}\` qu'attend l'étape`,
              pourquoi: `${consomme}; \`talked\` ne compte le nœud que pendant qu'il s'affiche: l'étape ne se franchira jamais`,
              comment:
                "faire revenir cette sortie au choix (`next` vers le nœud du choix), ou faire attendre à l'étape un fait écrit sur le bon chemin (`remember`) avec un dialogue de rattrapage",
            });
        }
    }
    const offerts = new Set<string>();
    for (const c of tous) for (const k of c.dons) offerts.add(k);
    if (offerts.size === 0) continue;
    const parSortie = new Map<string, Set<string>>();
    for (const c of tous) {
      const manque = [...offerts].filter((k) => !c.dons.has(k) && !rattrapage(ctx, d, k, lus));
      if (manque.length === 0) continue;
      const deja = parSortie.get(c.sortie) ?? new Set<string>();
      for (const k of manque) deja.add(k);
      parSortie.set(c.sortie, deja);
    }
    for (const [sortie, manque] of parSortie) {
      const depend = etapeQuiDepend(ctx, d, manque);
      if (filtre !== null && depend?.line.id !== filtre) continue;
      noter('porte-fermee', depend?.line.kind === 'main', {
        quete: depend?.line.id ?? null,
        etape: depend?.step.id ?? null,
        sujet: `dialogue ${d.id}`,
        quoi: `dans \`${d.id}\` (${d.villager}), la sortie par ${sortie} clôt le dialogue sans donner: ${[...manque].join(', ')}`,
        pourquoi: `${consomme}, et rien d'autre ne redonne cela (ni autre donnée, ni commerce, ressource ou recette)${depend === null ? '' : `; l'étape \`${depend.step.id}\` en dépend`}`,
        comment:
          "faire revenir cette sortie au choix au lieu de finir (`next` vers le nœud du choix), ou écrire un dialogue de rattrapage dont le `when` lit la fin de celui-ci (`dialogues.<lieu>.<id>` égal à `true`) et l'absence du don",
      });
    }
  }
}

// ---- assemblage

export function controler(ctx: Contexte, filtre: string | null): Constat[] {
  const constats: Constat[] = [];
  const noter: Noter = (regle, principale, c) => {
    const reglage = ctx.reglages.regles[regle];
    if (!reglage.active) return;
    constats.push({
      regle,
      gravite: principale ? reglage.gravite : reglage.secondaire,
      lieu: ctx.lieu,
      ...c,
    });
  };
  const lus = new Set(lectures(ctx).map((l) => l.cle));
  for (const line of Object.values(ctx.place.quests)) {
    if (filtre !== null && line.id !== filtre) continue;
    regleSorties(ctx, line, noter);
    for (const chapter of line.chapters)
      for (const step of chapter.steps) {
        regleObtenable(ctx, line, step, noter);
        regleSaison(ctx, line, step, noter);
        regleSaisonVariable(ctx, line, step, noter);
        regleOutil(ctx, line, step, noter);
        regleCible(ctx, line, step, noter);
        regleHabitant(ctx, line, step, noter);
        regleADeux(ctx, line, step, noter);
        regleAvisMuet(line, step, noter);
      }
  }
  reglePlace(ctx, filtre, lus, noter);
  regleFaits(ctx, filtre, noter);
  reglePorteFermee(ctx, filtre, lus, noter);
  // Une étape à l'arrêt déjà expliquée par une autre règle: le constat « sans sortie » se tait.
  const expliquees = new Set(
    constats
      .filter((c) => c.regle !== 'fait-orphelin' && c.gravite === 'erreur' && c.etape !== null)
      .map((c) => `${c.quete ?? ''}/${c.etape ?? ''}`),
  );
  return constats.filter(
    (c) =>
      !(
        c.regle === 'fait-orphelin' &&
        c.etape !== null &&
        expliquees.has(`${c.quete ?? ''}/${c.etape}`)
      ),
  );
}
