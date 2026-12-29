/**
 * La chronologie au plus tôt d'une partie, calculée sans jouer: pour chaque fait, objet, suite,
 * étape, dialogue, scène, habitant, commerce et lieu, le premier jour de jeu où il peut être là.
 * Le jour 1 est le premier jour de la partie (la saison de `temps.json`, `firstSeason`).
 *
 * Méthode: un point fixe. On part de « jamais » partout, puis on passe toutes les sources (étapes,
 * dialogues, scènes, commerces, ressources, cultures, pêche, insectes, recettes, plans, lettres,
 * événements, logements) en abaissant chaque jour trouvé, jusqu'à ce que plus rien ne baisse. Les
 * jours ne font que baisser et sont bornés: le calcul s'arrête toujours.
 *
 * C'est une borne optimiste: ce qui se joue au hasard (météo, rareté, amitié, argent) est supposé
 * favorable; une négation (`not`) est supposée vraie; un fait que le moteur écrit sans donnée
 * (souvenirs des habitants, cadeaux) est supposé vrai. Un « jamais » ou une attente trouvés ici sont
 * donc sûrs; ce qui paraît faisable peut encore coincer en vrai (voir les limites du relevé).
 *
 * Deux modes: `saisons` (le vrai calendrier) et `aveugle` (saisons et météo toujours favorables).
 * Leur écart dit ce qu'une étape attend d'une saison.
 */
import type { Content, PlaceContent } from '../../src/donnees/charger.ts';
import type { DialogueDef } from '../../src/donnees/schemas/dialogue.ts';
import type { QuestLineDef, StepCondition, StepEffect } from '../../src/donnees/schemas/quete.ts';
import type { Condition, Effect, FactValue } from '../../src/donnees/schemas/regles.ts';
import type { SceneDef } from '../../src/donnees/schemas/scene.ts';
import type { CalendarEventDef, Season, Weekday } from '../../src/donnees/schemas/temps.ts';
import { shopFacts } from '../../src/simulation/commerces/faits.ts';
import { obtainedKey } from '../../src/simulation/commandes/lecture.ts';
import { recipeKey } from '../../src/simulation/cuisine/recettes.ts';
import { onceKey } from '../../src/simulation/dialogues/conversation.ts';
import { planKey } from '../../src/simulation/fabrication/plans.ts';
import { housingFactKey, housingFacts } from '../../src/simulation/logement/faits.ts';
import { calendarOf, eventDayKey, occursOn } from '../../src/simulation/monde/calendrier.ts';
import { isStoryCondition } from '../../src/simulation/quetes/conditions.ts';
import { decisionKey, previousDecisionKey } from '../../src/simulation/quetes/decisions.ts';
import { arrivalKey, sceneKey, zoneKey } from '../../src/simulation/quetes/faits.ts';
import { prerequisites } from '../../src/simulation/quetes/moteur.ts';
import { playerFactKey } from '../../src/simulation/regles/memoire.ts';

export type Jour = number;
export const JAMAIS: Jour = Number.POSITIVE_INFINITY;
export type Mode = 'saisons' | 'aveugle';

/** Une source d'un objet, telle que le relevé la raconte. */
export interface Offre {
  readonly jour: Jour;
  /** Ce qui le donne, en clair (« commerce Épicerie Ferrand », « ressource Ronces à mûres »). */
  readonly via: string;
  /** Saisons où cette source donne, `null`: toutes. */
  readonly saisons: readonly Season[] | null;
  /** Outil à tenir, `null`: mains nues ou sans objet. */
  readonly outil: { readonly kind: string; readonly tier: number } | null;
}

/** Une étape, au plus tôt: ouverte, puis franchie. */
export interface JoursEtape {
  readonly ouverte: Jour;
  readonly franchie: Jour;
}

const INCONNU = 0;
const SAISONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const JOURS_SEMAINE: Record<string, Weekday> = {
  mon: 'monday',
  tue: 'tuesday',
  wed: 'wednesday',
  thu: 'thursday',
  fri: 'friday',
  sat: 'saturday',
  sun: 'sunday',
};
/** Points de pousse d'un jour arrosé (pluie ou arrosoir): `cultures/reglages.ts`. */
const POUSSE_ARROSEE = 2;
/** Passes au plus: bien au-delà de ce qu'il faut à Aubrune (une dizaine). */
const PASSES_MAX = 200;

function baisser<K>(map: Map<K, Jour>, cle: K, jour: Jour): boolean {
  const avant = map.get(cle) ?? JAMAIS;
  if (jour >= avant) return false;
  map.set(cle, jour);
  return true;
}

function valeurCle(value: FactValue | undefined): string {
  return value === undefined ? '*' : JSON.stringify(value);
}

/** Parcourt toutes les données à la recherche d'un motif (comme `quetes/valider.ts`). */
export function parcourir(value: unknown, visit: (node: Record<string, unknown>) => void): void {
  if (Array.isArray(value)) for (const x of value) parcourir(x, visit);
  else if (typeof value === 'object' && value !== null) {
    const node = value as Record<string, unknown>;
    visit(node);
    for (const x of Object.values(node)) parcourir(x, visit);
  }
}

/** La clé de l'étape dans les tables: `suite/étape`. */
export function cleEtape(quete: string, etape: string): string {
  return `${quete}/${etape}`;
}

/** La clé d'un objet d'un lieu dans les tables: `lieu/id`. */
export function cleLieu(lieu: string, id: string): string {
  return `${lieu}/${id}`;
}

export class Chronologie {
  readonly faits = new Map<string, Map<string, Jour>>();
  /** Faits comptés (`bump`): toute valeur numérique. */
  readonly compteurs = new Set<string>();
  readonly objets = new Map<string, Jour>();
  readonly sacs = new Map<string, Jour>();
  readonly recettes = new Map<string, Jour>();
  readonly plans = new Map<string, Jour>();
  readonly lieux = new Map<string, Jour>();
  readonly quetes = new Map<string, Jour>();
  readonly etapes = new Map<string, JoursEtape>();
  readonly quetesFinies = new Map<string, Jour>();
  /** Scènes lancées (`lieu/scène`) et vues jusqu'au bout. */
  readonly scenesLancees = new Map<string, Jour>();
  readonly scenesVues = new Map<string, Jour>();
  /** Dialogues: jour de chaque nœud atteint (`$fin` pour la fin), par `lieu/dialogue`. */
  readonly dialogues = new Map<string, Map<string, Jour>>();
  readonly habitants = new Map<string, Jour>();
  readonly decisions = new Map<string, Jour>();
  /** Sources de chaque objet, relevées à la dernière passe. */
  offres = new Map<string, Offre[]>();
  /** Faits lus hors des familles contrôlées (supposés vrais), pour les limites du relevé. */
  readonly faitsSupposes = new Set<string>();
  /** Faits qu'une donnée écrit sans que l'analyse sache la dater (supposés vrais). */
  readonly faitsNonDates = new Set<string>();
  /** Toutes les clés qu'un effet `remember` ou `bump` des données écrit (les deux joueurs avec `of`). */
  readonly ecritsQuelquePart = new Set<string>();
  /** Faits qu'un effet ou le moteur écrirait, mais dont la source n'est jamais atteinte. */
  readonly faitsJamaisEcrits = new Set<string>();
  passes = 0;

  private change = false;
  private offresPasse = new Map<string, Offre[]>();
  private readonly calendrier: { season: Season; weekday: Weekday }[] = [];
  private readonly familles: Set<string>;
  private readonly outils = new Map<string, { id: string; tier: number }[]>();
  private readonly plafonds = new Map<string, number>();
  private postes = new Map<string, Jour>();

  constructor(
    readonly content: Content,
    readonly mode: Mode,
    readonly horizon: number,
  ) {
    for (let d = 0; d <= horizon + 2; d++) {
      const c = calendarOf(content, Math.max(1, d));
      this.calendrier.push({ season: c.season, weekday: c.weekday });
    }
    parcourir([content.items, content.props, content.places], (node) => {
      if ((node.type !== 'remember' && node.type !== 'bump') || typeof node.key !== 'string')
        return;
      if (node.of === 'actor')
        for (const p of [0, 1] as const) this.ecritsQuelquePart.add(playerFactKey(node.key, p));
      else this.ecritsQuelquePart.add(node.key);
    });
    for (const def of Object.values(content.items)) {
      if (def.tool === null) continue;
      const liste = this.outils.get(def.tool.kind) ?? [];
      liste.push({ id: def.id, tier: def.tool.work?.tier ?? 0 });
      this.outils.set(def.tool.kind, liste);
    }
    this.familles = new Set([
      ...Object.keys(content.places),
      decisionKey('x').split('.')[0] ?? '',
      ...Object.values(content.places).flatMap((p) =>
        Object.values(p.shops).flatMap((s) =>
          [...shopFacts(content, s).keys()].map((k) => k.split('.')[0] ?? ''),
        ),
      ),
    ]);
  }

  // ---- calendrier

  saisonDu(jour: Jour): Season {
    return this.calendrier[Math.min(jour, this.horizon)]?.season ?? 'spring';
  }

  /** Le premier jour `>= des` (dans l'horizon) qui vérifie `ok`, sinon `JAMAIS`. */
  prochain(des: Jour, ok: (jour: number) => boolean): Jour {
    if (des === JAMAIS) return JAMAIS;
    for (let d = Math.max(1, des); d <= this.horizon; d++) if (ok(d)) return d;
    return JAMAIS;
  }

  /** Prochain jour d'une de ces saisons (liste vide ou mode aveugle: `des`). */
  enSaison(des: Jour, saisons: readonly string[]): Jour {
    if (this.mode === 'aveugle' || saisons.length === 0 || des === JAMAIS) return des;
    return this.prochain(des, (d) => saisons.includes(this.saisonDu(d)));
  }

  /** Prochain jour où l'une de ces météos peut tomber dans le lieu (climat de la saison). */
  enMeteo(
    des: Jour,
    lieu: string,
    meteos: readonly string[],
    saisons: readonly Season[] = [],
  ): Jour {
    if (this.mode === 'aveugle') return des;
    const climat = this.content.time.climates[lieu];
    return this.prochain(des, (d) => {
      const saison = this.saisonDu(d);
      if (saisons.length > 0 && !saisons.includes(saison)) return false;
      if (meteos.length === 0 || climat === undefined) return true;
      const poids = climat.seasons[saison].weights as Readonly<Record<string, number | undefined>>;
      return meteos.some((m) => (poids[m] ?? 0) > 0);
    });
  }

  private semaineOk(jour: number, jours: readonly string[] | undefined): boolean {
    if (jours === undefined || jours.length === 0) return true;
    const w = this.calendrier[Math.min(jour, this.horizon)]?.weekday;
    return jours.some((j) => (JOURS_SEMAINE[j] ?? j) === w);
  }

  // ---- faits

  /** La famille de ce fait est-elle écrite seulement par des données (et donc contrôlable) ? */
  familleControlee(cle: string): boolean {
    const parts = cle.split('.');
    const tete = parts[0] ?? '';
    if (this.familles.has(tete)) return true;
    const lieu = parts[1] ?? '';
    const connu = lieu in this.content.places;
    if (['dialogues', 'scenes', 'agenda', 'zones', 'dons'].includes(tete)) return connu;
    if (tete === 'habitants') return connu && parts.length === 3;
    return false;
  }

  /** Premier jour où ce fait vaut `equals` (ou existe); `INCONNU` hors des familles contrôlées. */
  jourFait(cle: string, equals?: FactValue): Jour {
    const valeurs = this.faits.get(cle);
    if (valeurs === undefined) {
      if (this.ecritsQuelquePart.has(cle)) {
        this.faitsNonDates.add(cle);
        return INCONNU;
      }
      if (this.familleControlee(cle)) return JAMAIS;
      this.faitsSupposes.add(cle);
      return INCONNU;
    }
    if (equals === undefined || this.compteurs.has(cle)) return valeurs.get('*') ?? JAMAIS;
    return valeurs.get(valeurCle(equals)) ?? JAMAIS;
  }

  ecrireFait(cle: string, valeur: FactValue | null, jour: Jour): void {
    if (jour === JAMAIS) {
      this.faitsJamaisEcrits.add(cle);
      return;
    }
    let valeurs = this.faits.get(cle);
    if (valeurs === undefined) {
      valeurs = new Map();
      this.faits.set(cle, valeurs);
      this.change = true;
    }
    if (valeur === null) {
      if (!this.compteurs.has(cle)) {
        this.compteurs.add(cle);
        this.change = true;
      }
    } else if (baisser(valeurs, valeurCle(valeur), jour)) this.change = true;
    if (baisser(valeurs, '*', jour)) this.change = true;
  }

  private ecrireFaitDeQui(cle: string, valeur: FactValue | null, jour: Jour, of?: string): void {
    if (of === undefined) this.ecrireFait(cle, valeur, jour);
    else for (const p of [0, 1] as const) this.ecrireFait(playerFactKey(cle, p), valeur, jour);
  }

  // ---- objets et outils

  proposer(item: string, offre: Offre): void {
    if (offre.jour === JAMAIS) {
      const liste = this.offresPasse.get(item) ?? [];
      liste.push(offre);
      this.offresPasse.set(item, liste);
      return;
    }
    const liste = this.offresPasse.get(item) ?? [];
    liste.push(offre);
    this.offresPasse.set(item, liste);
    if (baisser(this.objets, item, offre.jour)) {
      this.change = true;
      this.ecrireFait(obtainedKey(item), true, offre.jour);
      const sac = this.content.items[item]?.bag;
      if (sac !== undefined && baisser(this.sacs, sac, offre.jour)) this.change = true;
    }
  }

  jourObjet(item: string): Jour {
    return this.objets.get(item) ?? JAMAIS;
  }

  /** Premier jour où l'on tient un outil de cette sorte, de ce niveau au moins. */
  jourOutil(kind: string, tier: number): Jour {
    let best = JAMAIS;
    for (const def of this.outils.get(kind) ?? [])
      if (def.tier >= tier) best = Math.min(best, this.jourObjet(def.id));
    return best;
  }

  /** Premier jour où le sac porté a au moins `cases` cases. */
  jourSac(cases: number): Jour {
    let best = JAMAIS;
    for (const bag of this.content.bags.bags)
      if (bag.slots >= cases) best = Math.min(best, this.sacs.get(bag.id) ?? JAMAIS);
    return best;
  }

  // ---- conditions

  /** Premier jour `>= des` où toutes ces conditions peuvent être vraies ensemble, dans `lieu`. */
  quandTous(conditions: readonly StepCondition[], des: Jour, lieu: string): Jour {
    let t = des;
    for (let tour = 0; tour < 12 && t !== JAMAIS; tour++) {
      let suivant = t;
      for (const c of conditions) suivant = Math.max(suivant, this.quand(c, t, lieu));
      if (suivant === t) return t;
      t = suivant;
    }
    return t;
  }

  /** Premier jour `>= des` où cette condition peut être vraie, dans `lieu` (`JAMAIS`: jamais). */
  quand(c: StepCondition, des: Jour, lieu: string): Jour {
    if (des === JAMAIS) return JAMAIS;
    if (isStoryCondition(c)) return this.quandHistoire(c, des, lieu);
    return this.quandRegle(c, des, lieu);
  }

  private quandRegle(c: Condition, des: Jour, lieu: string): Jour {
    const apres = (jour: Jour): Jour => Math.max(des, jour);
    switch (c.type) {
      case 'all':
        return this.quandTous(c.conditions, des, lieu);
      case 'any':
        return Math.min(...c.conditions.map((x) => this.quand(x, des, lieu)));
      case 'not':
        return des;
      case 'remembered': {
        const cle = c.of === undefined ? c.key : playerFactKey(c.key, 0);
        return apres(this.jourFait(cle, c.equals));
      }
      case 'days_since': {
        const cle = c.of === undefined ? c.key : playerFactKey(c.key, 0);
        return apres(this.jourFait(cle) + (c.atLeast ?? 0));
      }
      case 'fact_at_least': {
        const cle = c.of === undefined ? c.key : playerFactKey(c.key, 0);
        return apres(this.jourFait(cle));
      }
      case 'need_at_least':
        return this.besoinAtteignable(lieu, c.need, c.value) ? des : JAMAIS;
      case 'item_in_bag':
        return apres(this.jourObjet(c.item));
      case 'item_owned':
        return apres(Math.min(...c.items.map((i) => this.jourObjet(i))));
      case 'harvested':
        return apres(Math.max(...c.objects.map((o) => this.jourRecolte(lieu, o))));
      case 'sown':
        return apres(this.jourSemis(lieu, c.objects, c.crop ?? null, des));
      case 'bag_slots_at_least':
        return apres(this.jourSac(c.slots));
      case 'instrument_out_of_tune':
      case 'wears_piece':
      case 'wears_tag':
      case 'money_at_least':
      case 'bond_at_least':
      case 'time_is':
        return des;
      case 'place_is':
        return c.place === lieu ? des : JAMAIS;
      case 'decision_is': {
        const jour = this.decisions.get(c.decision) ?? JAMAIS;
        return apres(c.state === 'last' ? jour + 1 : jour);
      }
      case 'event_is':
        return this.quandEvenement(lieu, c.events, c.when === 'tomorrow' ? 1 : 0, des);
      case 'weather_is':
        return this.enMeteo(des, lieu, c.weathers);
      case 'season_is':
        return this.enSaison(des, c.seasons);
      case 'weekday_is':
        return this.prochain(des, (d) => this.semaineOk(d, c.weekdays));
      default: {
        // Un type ajouté au moteur sans analyse casse la compilation ici.
        const jamais: never = c;
        throw new Error(`condition sans analyse: ${JSON.stringify(jamais)}`);
      }
    }
  }

  private quandHistoire(c: Exclude<StepCondition, Condition>, des: Jour, lieu: string): Jour {
    const apres = (jour: Jour): Jour => Math.max(des, jour);
    const place = this.content.places[lieu];
    switch (c.type) {
      case 'deliver':
        return apres(
          Math.max(this.jourObjet(c.item), this.habitants.get(cleLieu(lieu, c.villager)) ?? JAMAIS),
        );
      case 'reach':
        return place !== undefined && c.point in place.map.points ? des : JAMAIS;
      case 'talked': {
        const noeuds = this.dialogues.get(cleLieu(lieu, c.dialogue));
        return apres(noeuds?.get(c.node ?? '$debut') ?? JAMAIS);
      }
      case 'together':
        return des;
      case 'posture':
        return place?.map.objects.some(
          (o) => this.content.props[o.type]?.bricks.some((b) => b.brick === c.posture) === true,
        ) === true
          ? des
          : JAMAIS;
      case 'scene_seen':
        return apres(this.scenesVues.get(cleLieu(lieu, c.scene)) ?? JAMAIS);
      case 'quest_step':
        return apres(
          c.step === undefined
            ? (this.quetesFinies.get(c.quest) ?? JAMAIS)
            : (this.etapes.get(cleEtape(c.quest, c.step))?.franchie ?? JAMAIS),
        );
      default: {
        const jamais: never = c;
        throw new Error(`condition sans analyse: ${JSON.stringify(jamais)}`);
      }
    }
  }

  /** Premier jour `>= des` où l'un de ces événements du lieu a lieu (`decalage`: 1 pour la veille). */
  quandEvenement(lieu: string, ids: readonly string[], decalage: number, des: Jour): Jour {
    const evenements = (this.content.time.events[lieu] ?? []).filter((e) => ids.includes(e.id));
    let best = JAMAIS;
    for (const e of evenements) {
      const jour = this.prochain(des, (d) => {
        if (!this.aLieu(e, d + decalage)) return false;
        return this.quandTous(e.conditions, d + decalage, lieu) <= d + decalage;
      });
      best = Math.min(best, jour);
    }
    return best;
  }

  /** L'événement a lieu ce jour-là; sans saisons (mode aveugle), chaque saison au même jour. */
  private aLieu(e: CalendarEventDef, jour: number): boolean {
    if (this.mode === 'saisons') return occursOn(this.content, e, jour);
    for (let back = 0; back < e.days && jour - back >= 1; back++) {
      const date = calendarOf(this.content, jour - back);
      if (
        e.when.type === 'date' ? date.dayOfSeason === e.when.day : date.weekday === e.when.weekday
      )
        return true;
    }
    return false;
  }

  /** Le besoin peut-il monter jusque-là dans ce lieu (pompe, lit, nourriture, effet) ? */
  besoinAtteignable(lieu: string, besoin: string, valeur: number): boolean {
    return valeur <= this.plafondBesoin(lieu, besoin);
  }

  plafondBesoin(lieu: string, besoin: string): number {
    const cle = `${lieu}/${besoin}`;
    const connu = this.plafonds.get(cle);
    if (connu !== undefined) return connu;
    const plafond = this.calculerPlafond(lieu, besoin);
    this.plafonds.set(cle, plafond);
    return plafond;
  }

  private calculerPlafond(lieu: string, besoin: string): number {
    const place = this.content.places[lieu];
    if (place === undefined) return 0;
    let plafond = this.content.needs.start;
    for (const o of place.map.objects)
      for (const b of this.content.props[o.type]?.bricks ?? []) {
        if (b.brick === 'relieve' && b.need === besoin) plafond = Math.max(plafond, b.cap);
        if (b.brick === 'sleep' && besoin === 'sleep') plafond = Math.max(plafond, b.wakeAt);
      }
    if (besoin === 'hunger' && Object.values(this.content.items).some((i) => i.food !== null))
      plafond = 100;
    for (const d of place.dialogues)
      for (const n of Object.values(d.nodes)) {
        const effets =
          n.kind === 'effects'
            ? n.effects
            : n.kind === 'choice'
              ? n.options.flatMap((o) => o.effects)
              : [];
        for (const e of effets)
          if (e.type === 'change_need' && e.need === besoin && e.amount > 0)
            plafond = Math.max(plafond, e.cap);
      }
    return plafond;
  }

  /** Objet de la carte d'un lieu. */
  objetCarte(lieu: string, id: string): PlaceContent['map']['objects'][number] | undefined {
    return this.content.places[lieu]?.map.objects.find((o) => o.id === id);
  }

  /** Fiche de ressource d'un objet de la carte (`resource` de l'objet, sinon de sa brique). */
  ressourceDe(lieu: string, id: string): string | null {
    const o = this.objetCarte(lieu, id);
    if (o === undefined) return null;
    const brique = this.content.props[o.type]?.bricks.find((b) => b.brick === 'harvest');
    return brique?.brick === 'harvest' ? (o.resource ?? brique.resource) : null;
  }

  /** Premier jour où l'on peut récolter cet objet de la carte (présent, outil en main). */
  jourRecolte(lieu: string, id: string): Jour {
    const o = this.objetCarte(lieu, id);
    const ressource = this.content.resources[this.ressourceDe(lieu, id) ?? ''];
    if (o === undefined || ressource === undefined) return JAMAIS;
    const base = this.lieux.get(lieu) ?? JAMAIS;
    const present = this.quandTous(o.when ?? [], base, lieu);
    const outil = ressource.tool === null ? 1 : this.jourOutil(ressource.tool, ressource.minTier);
    return Math.max(present, outil);
  }

  /** Premier jour où l'on a semé (de `crop`, ou n'importe quoi) dans ces terres du lieu. */
  jourSemis(lieu: string, objets: readonly string[], crop: string | null, des: Jour): Jour {
    let best = JAMAIS;
    for (const id of objets) {
      const o = this.objetCarte(lieu, id);
      if (o === undefined) continue;
      const champ = this.content.props[o.type]?.bricks.find((b) => b.brick === 'field');
      if (champ?.brick !== 'field') continue;
      const present = this.quandTous(
        o.when ?? [],
        Math.max(des, this.lieux.get(lieu) ?? JAMAIS),
        lieu,
      );
      const beche = champ.tools.includes('spade') ? this.jourOutil('spade', 0) : 1;
      for (const def of Object.values(this.content.crops)) {
        if (crop !== null && def.id !== crop) continue;
        const jour = this.enSaison(Math.max(present, beche, this.jourObjet(def.seed)), def.seasons);
        best = Math.min(best, jour);
      }
    }
    return best;
  }

  // ---- effets

  /**
   * Applique des effets au jour `jour` dans `lieu`. `origine`: ce qui les donne, pour le relevé
   * des sources (« étape x de la suite y »).
   */
  appliquer(effets: readonly StepEffect[], jour: Jour, lieu: string, origine: string): void {
    if (jour === JAMAIS) return;
    for (const e of effets) this.appliquerUn(e, jour, lieu, origine);
  }

  private appliquerUn(e: StepEffect, jour: Jour, lieu: string, origine: string): void {
    switch (e.type) {
      case 'remember':
        this.ecrireFaitDeQui(e.key, e.value, jour, e.of);
        return;
      case 'bump':
        this.ecrireFaitDeQui(e.key, null, jour, e.of);
        return;
      case 'give_item':
        this.proposer(e.item, { jour, via: `don: ${origine}`, saisons: null, outil: null });
        return;
      case 'give_bag':
        if (baisser(this.sacs, e.bag, jour)) this.change = true;
        return;
      case 'give_recipe':
        if (baisser(this.recettes, e.recipe, jour)) this.change = true;
        this.ecrireFait(recipeKey(e.recipe), 0, jour);
        return;
      case 'give_plan':
        if (baisser(this.plans, e.plan, jour)) this.change = true;
        this.ecrireFait(planKey(e.plan), 0, jour);
        return;
      case 'choose': {
        const options = new Set<FactValue>([e.option]);
        if (baisser(this.decisions, e.decision, jour)) this.change = true;
        for (const v of options) {
          this.ecrireFait(decisionKey(e.decision), v, jour);
          for (const p of [0, 1] as const) this.ecrireFait(decisionKey(e.decision, p), v, jour);
          this.ecrireFait(previousDecisionKey(e.decision), v, jour + 1);
        }
        return;
      }
      case 'unlock_zone':
        this.ecrireFait(zoneKey(lieu, e.zone), true, jour);
        return;
      case 'villager_arrives':
        this.ecrireFait(arrivalKey(lieu, e.villager), true, jour);
        return;
      case 'open_quest':
        if (baisser(this.quetes, e.quest, jour)) this.change = true;
        return;
      case 'play_scene':
        if (baisser(this.scenesLancees, cleLieu(lieu, e.scene), jour)) this.change = true;
        return;
      case 'travel_to':
        // Train de nuit: on arrive le matin suivant.
        if (e.place in this.content.places && baisser(this.lieux, e.place, jour + 1))
          this.change = true;
        return;
      case 'take_item':
      case 'give_money':
      case 'take_money':
      case 'change_bond':
      case 'change_need':
      case 'open_shop':
      case 'give_entry':
      case 'give_piece':
      case 'reveal_look':
      case 'tune_instrument':
      case 'adopt_animal':
        return;
      default: {
        const jamais: never = e;
        throw new Error(`effet sans analyse: ${JSON.stringify(jamais)}`);
      }
    }
  }

  /** Premier jour où les objets que reprennent ces effets sont en poche (`take_item`). */
  jourRepris(effets: readonly Effect[], des: Jour): Jour {
    let t = des;
    for (const e of effets) if (e.type === 'take_item') t = Math.max(t, this.jourObjet(e.item));
    return t;
  }

  // ---- le point fixe

  calculer(): this {
    const depart = this.content.settings.start.place;
    this.lieux.set(depart, 1);
    for (let passe = 0; passe < PASSES_MAX; passe++) {
      this.change = false;
      this.offresPasse = new Map();
      this.postes = new Map();
      this.passe();
      this.passes = passe + 1;
      if (!this.aBouge()) break;
    }
    this.offres = this.offresPasse;
    return this;
  }

  /** Lu à travers une méthode: `passe()` le modifie, ce que le contrôle de flux ne voit pas. */
  private aBouge(): boolean {
    return this.change;
  }

  private passe(): void {
    for (const place of Object.values(this.content.places)) {
      const lieu = place.def.id;
      const base = this.lieux.get(lieu) ?? JAMAIS;
      this.passeHabitants(place, base);
      this.passeQuetes(place, base);
      this.passeScenes(place, base);
      for (const d of place.dialogues) this.passeDialogue(place, d, base);
      this.passeCommerces(place, base);
      this.passeNature(place, base);
      this.passeEvenements(place, base);
      this.passeLettres(place, base);
      this.passeLogements(place, base);
      this.passeVehicules(place, base);
    }
    this.passeAteliers();
  }

  private passeHabitants(place: PlaceContent, base: Jour): void {
    const lieu = place.def.id;
    for (const h of place.villagers) {
      const arrives = h.life?.arrives ?? null;
      const jour = arrives === null ? base : this.quandTous(arrives, base, lieu);
      if (baisser(this.habitants, cleLieu(lieu, h.id), jour)) this.change = true;
    }
  }

  private passeQuetes(place: PlaceContent, base: Jour): void {
    const lieu = place.def.id;
    for (const line of Object.values(place.quests)) {
      const ouverte = this.quandTous(line.requires, base, lieu);
      if (baisser(this.quetes, line.id, ouverte)) this.change = true;
      this.passeSuite(line, lieu, this.quetes.get(line.id) ?? JAMAIS);
    }
  }

  private passeSuite(line: QuestLineDef, lieu: string, ouverte: Jour): void {
    let debutActe = ouverte;
    for (const chapter of line.chapters) {
      let finActe = debutActe;
      chapter.steps.forEach((step, i) => {
        const avant = prerequisites(chapter, i);
        let jour = debutActe;
        for (const id of avant)
          jour = Math.max(jour, this.etapes.get(cleEtape(line.id, id))?.franchie ?? JAMAIS);
        const franchie = this.quandTous(step.done, jour, lieu);
        const cle = cleEtape(line.id, step.id);
        const ancien = this.etapes.get(cle);
        if (ancien === undefined || jour < ancien.ouverte || franchie < ancien.franchie) {
          this.etapes.set(cle, {
            ouverte: Math.min(jour, ancien?.ouverte ?? JAMAIS),
            franchie: Math.min(franchie, ancien?.franchie ?? JAMAIS),
          });
          this.change = true;
        }
        const origine = `étape ${step.id} de la suite ${line.id}`;
        this.appliquer(step.onStart, jour, lieu, origine);
        this.appliquer(step.onDone, franchie, lieu, origine);
        finActe = Math.max(finActe, franchie);
      });
      debutActe = finActe;
    }
    if (baisser(this.quetesFinies, line.id, debutActe)) this.change = true;
  }

  private passeScenes(place: PlaceContent, base: Jour): void {
    const lieu = place.def.id;
    for (const scene of Object.values(place.scenes)) {
      const cle = cleLieu(lieu, scene.id);
      const declenchee =
        scene.trigger === null ? JAMAIS : this.quandTous(scene.trigger.when, base, lieu);
      if (baisser(this.scenesLancees, cle, declenchee)) this.change = true;
      const fin = this.deroulerScene(scene, this.scenesLancees.get(cle) ?? JAMAIS, lieu);
      if (baisser(this.scenesVues, cle, fin)) this.change = true;
      this.ecrireFait(sceneKey(lieu, scene.id), null, fin);
    }
  }

  private deroulerScene(scene: SceneDef, debut: Jour, lieu: string): Jour {
    let t = debut;
    for (const beat of scene.beats) {
      if (beat.do === 'await')
        for (const part of beat.parts) t = this.quandTous(part.done, t, lieu);
      if (beat.do === 'effects') this.appliquer(beat.effects, t, lieu, `scène ${scene.id}`);
    }
    return t;
  }

  private passeDialogue(place: PlaceContent, d: DialogueDef, base: Jour): void {
    const lieu = place.def.id;
    const present = this.habitants.get(cleLieu(lieu, d.villager)) ?? JAMAIS;
    const debut = this.quandTous(d.when, Math.max(base, present), lieu);
    const cle = cleLieu(lieu, d.id);
    let noeuds = this.dialogues.get(cle);
    if (noeuds === undefined) {
      noeuds = new Map();
      this.dialogues.set(cle, noeuds);
    }
    const origine = `dialogue ${d.id} (${d.villager})`;
    const carte = noeuds;
    const atteindre = (id: string | null, jour: Jour): boolean => {
      if (jour === JAMAIS) return false;
      return baisser(carte, id ?? '$fin', jour);
    };
    if (atteindre('$debut', debut)) this.change = true;
    if (atteindre(d.start, debut)) this.change = true;
    // Relaxation dans le graphe du dialogue (petit: quelques dizaines de nœuds au plus).
    for (let tour = 0, bouge = true; bouge && tour < 64; tour++) {
      bouge = false;
      for (const [id, node] of Object.entries(d.nodes)) {
        const t = noeuds.get(id) ?? JAMAIS;
        if (t === JAMAIS) continue;
        switch (node.kind) {
          case 'line':
            bouge = atteindre(node.next, t) || bouge;
            break;
          case 'choice':
            for (const o of node.options) {
              const t2 = this.jourRepris(o.effects, this.quandTous(o.when, t, lieu));
              this.appliquer(o.effects, t2, lieu, origine);
              bouge = atteindre(o.next, t2) || bouge;
            }
            break;
          case 'branch':
            for (const c of node.cases)
              bouge = atteindre(c.next, this.quandTous(c.when, t, lieu)) || bouge;
            bouge = atteindre(node.otherwise, t) || bouge;
            break;
          case 'effects': {
            const t2 = this.jourRepris(node.effects, t);
            this.appliquer(node.effects, t2, lieu, origine);
            bouge = atteindre(node.next, t2) || bouge;
            if (node.otherwise !== undefined) bouge = atteindre(node.otherwise, t) || bouge;
            break;
          }
        }
      }
      if (bouge) this.change = true;
    }
    // Faits du moteur: le nœud où l'on en est, puis `true` une fois allé au bout.
    if (d.once !== null) {
      const cles =
        d.once === 'duo' ? [onceKey(lieu, d, 0)] : [onceKey(lieu, d, 0), onceKey(lieu, d, 1)];
      for (const k of cles) {
        for (const [id, t] of noeuds) if (!id.startsWith('$')) this.ecrireFait(k, id, t);
        this.ecrireFait(k, true, noeuds.get('$fin') ?? JAMAIS);
      }
    }
  }

  /** Premier jour `>= des` où ce commerce est tenu (commerçant là, à son poste, conditions vraies). */
  jourCommerce(place: PlaceContent, id: string, des: Jour): Jour {
    const lieu = place.def.id;
    const shop = place.shops[id];
    if (shop === undefined) return JAMAIS;
    // Un tronc n'attend personne: il vend dès que ses conditions sont vraies.
    const present =
      shop.unattended === undefined
        ? (this.habitants.get(cleLieu(lieu, shop.keeper)) ?? JAMAIS)
        : 0;
    const t = this.quandTous(shop.when ?? [], Math.max(des, present), lieu);
    const evenements = (this.content.time.events[lieu] ?? []).filter(
      (e) => e.activates.shop === id,
    );
    const postes = (place.villagers.find((h) => h.id === shop.keeper)?.life?.schedule ?? []).filter(
      (e) => e.shop === id,
    );
    let best =
      evenements.length > 0
        ? this.quandEvenement(
            lieu,
            evenements.map((e) => e.id),
            0,
            t,
          )
        : JAMAIS;
    if (postes.length === 0 && evenements.length === 0) return t;
    for (const e of postes) {
      const jour = this.prochain(t, (d) => {
        if (!this.semaineOk(d, e.days)) return false;
        if (
          this.mode === 'saisons' &&
          e.seasons !== undefined &&
          !e.seasons.includes(this.saisonDu(d))
        )
          return false;
        if (this.mode === 'saisons' && e.weathers !== undefined)
          if (this.enMeteo(d, lieu, e.weathers) !== d) return false;
        return this.quandTous(e.when ?? [], d, lieu) <= d;
      });
      best = Math.min(best, jour);
    }
    return best;
  }

  private passeCommerces(place: PlaceContent, base: Jour): void {
    const lieu = place.def.id;
    for (const shop of Object.values(place.shops)) {
      const ouvert = this.jourCommerce(place, shop.id, base);
      for (const [cle, valeurs] of shopFacts(this.content, shop))
        if (valeurs === null) this.ecrireFait(cle, null, ouvert);
        else for (const v of valeurs) this.ecrireFait(cle, v, ouvert);
      for (const s of shop.sells) {
        const jour = s.unlock === undefined ? ouvert : this.quandTous([s.unlock], ouvert, lieu);
        this.proposer(s.item, {
          jour,
          via: `commerce ${shop.name} (${lieu})`,
          saisons: null,
          outil: null,
        });
      }
    }
  }

  private passeNature(place: PlaceContent, base: Jour): void {
    const lieu = place.def.id;
    for (const o of place.map.objects) {
      const present = this.quandTous(o.when ?? [], base, lieu);
      for (const b of this.content.props[o.type]?.bricks ?? []) {
        if (b.brick === 'gather') {
          const outil = b.tool === null ? present : Math.max(present, this.jourOutil(b.tool, 0));
          this.proposer(b.gives.item, {
            jour: outil,
            via: `cueillette ${o.id} (${lieu})`,
            saisons: null,
            outil: b.tool === null ? null : { kind: b.tool, tier: 0 },
          });
        }
        if (b.brick === 'harvest') {
          const r = this.content.resources[o.resource ?? b.resource];
          if (r === undefined) continue;
          const pret =
            r.tool === null ? present : Math.max(present, this.jourOutil(r.tool, r.minTier));
          for (const entree of r.loot) {
            const jour = this.enMeteo(pret, lieu, entree.weathers, entree.seasons);
            this.proposer(entree.item, {
              jour,
              via: `ressource ${r.name} (${o.id}, ${lieu})`,
              saisons: entree.seasons.length === 0 ? null : entree.seasons,
              outil: r.tool === null ? null : { kind: r.tool, tier: r.minTier },
            });
          }
        }
        if (b.brick === 'field') this.passeChamp(lieu, o.id, present, b.tools.includes('spade'));
      }
    }
    for (const g of place.map.groundItems ?? [])
      this.proposer(g.item, {
        jour: base,
        via: `au sol ${g.id} (${lieu})`,
        saisons: null,
        outil: null,
      });
    // Pêche: les tables des coins de pêche du lieu, canne en main.
    const canne = this.jourOutil('rod', 0);
    for (const spot of place.def.fishing ?? [])
      for (const ligne of spot.table) {
        const prise = this.content.catches[ligne.catch];
        if (prise === undefined) continue;
        this.proposer(prise.item, {
          jour: this.enMeteo(Math.max(base, canne), lieu, prise.weathers, prise.seasons),
          via: `pêche ${prise.id} (${spot.id}, ${lieu})`,
          saisons: prise.seasons.length === 0 ? null : prise.seasons,
          outil: { kind: 'rod', tier: 0 },
        });
      }
    for (const prise of Object.values(this.content.catches)) {
      const u = prise.unique;
      if (u === undefined || !prise.places.includes(lieu)) continue;
      let jour = this.quandTous(u.when, Math.max(base, canne), lieu);
      if (u.bait !== null) jour = Math.max(jour, this.jourObjet(u.bait));
      this.ecrireFait(u.fact, true, jour);
      if (u.toBag)
        this.proposer(prise.item, {
          jour,
          via: `prise unique ${prise.id} (${lieu})`,
          saisons: null,
          outil: { kind: 'rod', tier: 0 },
        });
    }
    // Insectes au filet.
    const filet = this.jourOutil('net', 0);
    for (const insecte of Object.values(this.content.book.insects)) {
      if (insecte.item === null || !insecte.places.includes(lieu)) continue;
      const r = insecte.rarity;
      this.proposer(insecte.item, {
        jour: this.enMeteo(Math.max(base, filet), lieu, r.weathers, r.seasons),
        via: `insecte ${insecte.id} (${lieu})`,
        saisons: r.seasons.length === 0 ? null : r.seasons,
        outil: { kind: 'net', tier: 0 },
      });
    }
  }

  /** Une terre cultivable: chaque culture dont la graine s'obtient, semée en saison, mûrie. */
  private passeChamp(lieu: string, objet: string, present: Jour, beche: boolean): void {
    const pret = beche ? Math.max(present, this.jourOutil('spade', 0)) : present;
    for (const crop of Object.values(this.content.crops)) {
      const seme = this.enSaison(Math.max(pret, this.jourObjet(crop.seed)), crop.seasons);
      let reste = crop.stages.reduce((a, b) => a + b, 0);
      let jour = seme;
      while (jour !== JAMAIS && reste > 0) {
        jour += 1;
        if (jour > this.horizon) jour = JAMAIS;
        else if (
          this.mode === 'aveugle' ||
          crop.seasons.length === 0 ||
          crop.seasons.includes(this.saisonDu(jour))
        )
          reste -= POUSSE_ARROSEE;
      }
      for (const q of crop.qualities)
        this.proposer(q.item, {
          jour,
          via: `culture ${crop.name} (${objet}, ${lieu})`,
          saisons: crop.seasons.length === 0 ? null : crop.seasons,
          outil: beche ? { kind: 'spade', tier: 0 } : null,
        });
    }
  }

  private passeEvenements(place: PlaceContent, base: Jour): void {
    const lieu = place.def.id;
    for (const e of this.content.time.events[lieu] ?? []) {
      const jour = this.quandEvenement(lieu, [e.id], 0, base);
      this.ecrireFait(eventDayKey(lieu, e.id), null, jour);
      for (const f of e.activates.facts) this.ecrireFait(f.key, f.value, jour);
    }
  }

  private passeLettres(place: PlaceContent, base: Jour): void {
    const orders = place.orders;
    if (orders === null) return;
    const lieu = place.def.id;
    const guichet = this.quandTous(orders.desk.when, base, lieu);
    for (const lettre of Object.values(orders.letters)) {
      const prete = this.quandTous(lettre.when, guichet, lieu);
      const jour = this.quandEvenement(lieu, [orders.desk.event], 0, prete);
      this.appliquer(lettre.attach, jour, lieu, `lettre ${lettre.id}`);
    }
  }

  private passeLogements(place: PlaceContent, base: Jour): void {
    const lieu = place.def.id;
    for (const h of Object.values(place.housings)) {
      const faits = housingFacts(lieu, h);
      const pieces = new Map<string, Jour>();
      for (const room of h.rooms) {
        let jour = base;
        for (const r of room.requires) jour = Math.max(jour, pieces.get(r) ?? JAMAIS);
        for (const s of room.stages) {
          jour = this.quandTous(s.when, jour, lieu);
          for (const m of s.materials) jour = Math.max(jour, this.jourObjet(m.item));
        }
        pieces.set(room.id, jour);
        const cle = housingFactKey(lieu, h.id, room.id);
        for (const v of faits.get(cle) ?? []) this.ecrireFait(cle, v, jour);
      }
      for (const [cle, valeurs] of faits)
        if (!pieces.has(cle.split('.').at(-1) ?? ''))
          for (const v of valeurs) this.ecrireFait(cle, v, base);
    }
  }

  private passeVehicules(place: PlaceContent, base: Jour): void {
    const lieu = place.def.id;
    for (const v of Object.values(place.vehicles)) {
      const sorti = this.quandTous(v.available, base, lieu);
      for (const arret of v.stops)
        for (const regle of arret.arrive ?? [])
          this.appliquer(
            regle.effects,
            this.quandTous(regle.when, sorti, lieu),
            lieu,
            `${v.name}, arrêt ${arret.name}`,
          );
    }
  }

  /** Jour où un poste (brique `cook` ou `craft`) est à portée: posé sur une carte, ou meuble acquis. */
  private jourPoste(
    cle: string,
    ok: (bricks: readonly { brick: string; station?: string }[]) => boolean,
  ): Jour {
    const connu = this.postes.get(cle);
    if (connu !== undefined) return connu;
    let best = JAMAIS;
    for (const place of Object.values(this.content.places)) {
      const base = this.lieux.get(place.def.id) ?? JAMAIS;
      for (const o of place.map.objects)
        if (ok(this.content.props[o.type]?.bricks ?? []))
          best = Math.min(best, this.quandTous(o.when ?? [], base, place.def.id));
      for (const h of Object.values(place.housings))
        for (const f of [...(h.furnished ?? []).map((x) => x.prop), ...Object.keys(h.stock)])
          if (ok(this.content.props[f]?.bricks ?? [])) best = Math.min(best, base);
    }
    for (const item of Object.values(this.content.items))
      if (item.prop !== undefined && ok(this.content.props[item.prop]?.bricks ?? []))
        best = Math.min(best, this.jourObjet(item.id));
    this.postes.set(cle, best);
    return best;
  }

  private passeAteliers(): void {
    for (const r of Object.values(this.content.recipes)) {
      const connue =
        r.known === 'start' || r.learn?.trial === true
          ? 1
          : Math.min(
              this.recettes.get(r.id) ?? JAMAIS,
              this.jourFaitDonnees(recipeKey(r.id)),
              r.learn?.book === undefined ? JAMAIS : this.jourObjet(r.learn.book),
            );
      const poste = this.jourPoste(`cook:${r.station}`, (bricks) =>
        bricks.some((b) => b.brick === 'cook' && b.station === r.station),
      );
      let jour = Math.max(connue, poste);
      for (const i of [...r.inputs, ...(r.second?.inputs ?? [])])
        jour = Math.max(jour, this.jourObjet(i.item));
      const via = `recette ${r.name}`;
      for (const out of [r.output, r.quality?.good, r.quality?.perfect])
        if (out !== undefined) this.proposer(out.item, { jour, via, saisons: null, outil: null });
    }
    for (const p of Object.values(this.content.plans)) {
      const connu =
        p.source === 'start'
          ? 1
          : Math.min(
              this.plans.get(p.id) ?? JAMAIS,
              this.jourFaitDonnees(planKey(p.id)),
              p.paper === undefined ? JAMAIS : this.jourObjet(p.paper),
            );
      const service = p.makes.kind === 'upgrade' ? 'upgrade' : 'make';
      const poste = this.jourPoste(`craft:${p.station}:${service}`, (bricks) =>
        bricks.some(
          (b) =>
            b.brick === 'craft' &&
            b.station === p.station &&
            (b as { services?: readonly string[] }).services?.includes(service) === true,
        ),
      );
      let jour = Math.max(connu, poste);
      for (const m of p.materials) jour = Math.max(jour, this.jourObjet(m.item));
      const via = `plan ${p.name}`;
      if (p.makes.kind === 'item')
        this.proposer(p.makes.item, { jour, via, saisons: null, outil: null });
      else if (p.makes.kind === 'furniture')
        for (const variante of p.makes.variants)
          this.proposer(variante.item, { jour, via, saisons: null, outil: null });
      else {
        const de = this.content.items[p.makes.from];
        const up = de?.tool?.work?.upgrade ?? null;
        if (up === null) continue;
        jour = Math.max(jour, this.jourObjet(p.makes.from));
        for (const m of up.cost.items) jour = Math.max(jour, this.jourObjet(m.item));
        this.proposer(up.to, { jour, via: `${via} (amélioration)`, saisons: null, outil: null });
      }
    }
  }

  /** Jour d'un fait écrit par les données seulement (jamais « supposé »). */
  private jourFaitDonnees(cle: string): Jour {
    return this.faits.get(cle)?.get('*') ?? JAMAIS;
  }

  /** Les saisons où l'on est, dans l'ordre, pour le relevé. */
  static readonly SAISONS = SAISONS;
}
