/**
 * Des journées d'Hautefonte enchaînées, nuit comprise, voitures et vraie foule du jeu, et ce qu'on y
 * relève. Les voitures partent de leur place de repos, comme après un chargement.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import type { PlaceContent } from '../../src/donnees/charger.ts';
import { chargerContexte, dossierPlan, lirePlan } from '../lieu/source.ts';
import { fabriquer } from '../lieu/chaine.ts';
import { CADRES, lireRames, regarder, vueVierge, type Vue } from './cadres.ts';
import { Joueurs, type Sorte } from './joueurs.ts';
import { Passants, type PlaceVraie } from './passants.ts';
import {
  lierBlocs,
  lirePlanDesTours,
  morceaux,
  morceauxDans,
  preparer,
  PAS,
  type Morceau,
  type Passage,
  type Tour,
} from './plan.ts';
import { REGLAGES } from './reglages.ts';
import { Circulation, ecart, ecartCorps, type Voiture } from './voitures.ts';

const LIEU = 'hautefonte';
/** La foule qui sert à trouver les passages: une donnée du plan, la même pour toutes les graines. */
const GRAINE_DU_PLAN = 7;
const GRAINES_DU_DELAI = [7, 101, 202];
const MINUTES_DU_JOUR = 1440;
const SECONDES_PAR_HEURE = 125;
const PAR_MINUTE = SECONDES_PAR_HEURE / 60;
/** Au-delà, une attente se compte (s). */
const LONGUE = 45;
/** Le temps du processeur se compte après cette chauffe (s simulées). */
const CHAUFFE = 60;

/**
 * `fige`: une scène de 2 min fige l'heure à 18 h. `file`: l'heure va douze fois plus vite pendant
 * 20 s, à 18 h.
 */
export type Cas = 'normal' | 'fige' | 'file';

export interface Fenetre {
  readonly de: number;
  file: { voitures: number; ou: string };
  arret: { duree: number; ou: string; cause: string };
  amas: { nombre: number; coin: number; ou: string };
  attentePassant: number;
  sonnettes: number;
  demandees: number;
  secondes: number;
  /** Secondes de voiture hors de sa place de repos, toutes voitures additionnées. */
  enService: number;
  readonly vues: Vue[];
}

export interface Groupe {
  readonly x: number;
  readonly y: number;
  readonly lieu: string;
}

export interface Releve {
  readonly titre: string;
  readonly fenetres: Fenetre[];
  /** Attentes de plus de 45 s hors arrêt, repos, scène figée et joueur occupé; la plus longue par cause. */
  readonly attentes: string[];
  /** Le temps dû à un joueur occupé, resté sur la file, de proche en proche: au-delà de 45 s, et au pire. */
  readonly occupees: string[];
  occupeePire: number;
  /** La plus longue attente de toute la durée simulée, comptée comme `attentes` (s). */
  attentePire: number;
  readonly pires: ReadonlyMap<string, { duree: number; ou: string }>;
  /** Pas où deux voitures se touchent, et où une voiture qui roule touche un joueur sans le pousser. */
  contacts: number;
  contactsJoueur: number;
  plusPres: number;
  /** Secondes où une voiture pousse un joueur, et où il est coincé. */
  pousse: number;
  coince: number;
  /** Du premier arrêt devant un joueur à la route libre (s). */
  depasse: { duree: number; ou: string };
  /** Au-delà du double du temps d'arrêt, et appelée sans pouvoir quitter sa place (s). */
  arretTrop: number;
  reposTrop: number;
  boucles: number;
  file: { voitures: number; ou: string };
  /** Secondes de passant dans une voiture qui roule, puis arrêtée. */
  traverses: number;
  traversesArret: number;
  retardPassant: number;
  attentePassant: number;
  fermeture: { duree: number; ou: string };
  minuteSonnettes: number;
  tourLent: { duree: number; qui: string };
  readonly couts: number[];
  readonly groupes: readonly Groupe[];
  readonly prevenir: readonly number[];
}

export interface Options {
  readonly jours: number;
  readonly heures: readonly number[];
  readonly joueurs: Sorte;
  readonly graine?: number;
  readonly cas?: Cas;
  /** Heure de départ (minutes): celle d'un chargement. */
  readonly de?: number;
  /** Minutes simulées, au lieu de `jours`, pour un essai court. */
  readonly duree?: number;
}

const fr = (n: number): string => n.toFixed(1).replace('.', ',');

/** Le nom de l'endroit, pour qui lit le relevé. */
function lieuDe(x: number, y: number): string {
  const rues: readonly (readonly [string, number, number, number, number])[] = [
    ['carrefour de la Lampisterie', 112, 411, 18, 18],
    ['Lampisterie', 114, 384, 14, 27],
    ['cul-de-sac de la Lampisterie', 114, 429, 14, 20],
    ['place de la Gare', 95, 344, 50, 40],
    ['rue des Voyageurs', 128, 384, 50, 12],
    ['rue du Buffet', 176, 353, 12, 60],
    ["rue de l'Horloge", 145, 344, 45, 12],
    ['boulevard', 188, 316, 14, 110],
    ['rue du Terminus', 0, 412, 224, 16],
    ['rue de la Compagnie', 84, 320, 12, 92],
    ['rue de la Compagnie', 0, 320, 96, 14],
    ['rue des Aiguilleurs', 40, 334, 14, 80],
  ];
  const rue = rues.find(([, rx, ry, w, h]) => x >= rx && x < rx + w && y >= ry && y < ry + h);
  return `${rue?.[0] ?? 'ailleurs'} (${String(Math.round(x))}; ${String(Math.round(y))})`;
}

export async function charger(): Promise<PlaceContent> {
  const fab = await fabriquer(lirePlan(dossierPlan(LIEU)), chargerContexte(LIEU), undefined, {
    brut: true,
  });
  if (fab.rapport.erreurs.length > 0) throw new Error(fab.rapport.erreurs.join('\n'));
  const lire = (nom: string): unknown => JSON.parse(fab.fichiers.get(nom) ?? 'null');
  const [{ MapSchema }, { CrowdSchema }, { crowdSolids }] = await Promise.all([
    import('../../src/donnees/schemas/lieu.ts'),
    import('../../src/donnees/schemas/foule.ts'),
    import('../../src/simulation/foule/carte.ts'),
  ]);
  const map = v.parse(MapSchema, lire('carte.json'));
  const crowd = v.parse(CrowdSchema, lire('foule.json'));
  const { meubles } = chargerContexte(LIEU);
  // La foule ne lit du lieu que son nom, sa carte, ses couloirs et ses meubles solides.
  return {
    def: { id: LIEU },
    map,
    crowd,
    crowdSolids: crowdSolids(map, (type) => meubles.get(type)),
  } as unknown as PlaceContent;
}

/** Le terrain, une fois pour toutes les graines. */
async function preparerLieu(
  delaisDe: (groupes: readonly Groupe[]) => number[] = lireDelais,
): Promise<{
  readonly tours: Tour[];
  readonly zones: number;
  readonly groupes: Groupe[];
  readonly prevenir: number[];
  readonly bande: (x: number, y: number) => number;
  readonly bouche: (x: number, y: number) => boolean;
  readonly foule: (graine: number) => (minute: number, sortie: PlaceVraie[]) => number;
  readonly rames: Awaited<ReturnType<typeof lireRames>>['rames'];
}> {
  const place = await charger();
  const [{ prepareCrowd, crowdAtTime }, { crowdGround, crowdSolids, groundAt, GROUND }] =
    await Promise.all([
      import('../../src/simulation/foule/index.ts'),
      import('../../src/simulation/foule/carte.ts'),
    ]);
  const { rames, passages } = await lireRames(place, SECONDES_PAR_HEURE);
  const partout = { minX: -1e4, minY: -1e4, maxX: 1e4, maxY: 1e4 };
  const foule = (graine: number) => {
    const plan = prepareCrowd(place, graine, SECONDES_PAR_HEURE, undefined, passages);
    if (plan === null) throw new Error('lieu sans foule');
    return (minute: number, sortie: PlaceVraie[]): number =>
      crowdAtTime(plan, minute, partout, sortie as never[], 2000);
  };
  const sol = crowdGround(place.map, place.crowdSolids);
  const route = (x: number, y: number): boolean => (groundAt(sol, x, y) & GROUND.road) !== 0;
  const plan = lirePlanDesTours();
  // Les joueurs marchent dans la ville où les voitures roulent: celles que le plan lève n'y sont plus.
  const aLever = new Set(plan.aLever);
  const { meubles } = chargerContexte(LIEU);
  const solides = crowdSolids(
    { objects: place.map.objects.filter((o) => !aLever.has(o.id)) },
    (type) => meubles.get(type),
  );
  const libre = crowdGround(place.map, solides);
  const bouche = (x: number, y: number): boolean =>
    (groundAt(libre, x, y) & (GROUND.wall | GROUND.solid)) !== 0;
  const tours = preparer(plan);
  const vrais: PlaceVraie[] = [];
  const duPlan = foule(GRAINE_DU_PLAN);
  const passants = (minute: number): number => duPlan(minute, vrais);
  const { groupes, bandes } = trouverPassages(tours, plan.zones, passants, vrais, route);
  const bande = (x: number, y: number): number => bandes.get(cle(x, y)) ?? -1;
  const prevenir = delaisDe(groupes);
  return { tours, zones: plan.zones.length, groupes, prevenir, bande, bouche, foule, rames };
}

const DELAIS = fileURLToPath(new URL('delais.json', import.meta.url));

/** Les délais écrits par `pnpm circulation --delais`; un passage sans délai arrête tout. */
function lireDelais(groupes: readonly Groupe[]): number[] {
  const Delais = v.array(v.object({ x: v.number(), y: v.number(), secondes: v.number() }));
  const lus = v.parse(Delais, JSON.parse(readFileSync(DELAIS, 'utf8')));
  return groupes.map((g) => {
    const lu = lus.find((d) => Math.hypot(d.x - g.x, d.y - g.y) < 2);
    if (lu === undefined)
      throw new Error(`passage neuf, ${g.lieu}: relancer « pnpm circulation --delais »`);
    return lu.secondes;
  });
}

/** Refait `delais.json`, sur trois foules: le plus lent des trois. À relancer si la foule change. */
export async function ecrireDelais(): Promise<string> {
  const lieu = await preparerLieu(() => []);
  const vrais: PlaceVraie[] = [];
  const parGraine = GRAINES_DU_DELAI.map((graine) => {
    const foule = lieu.foule(graine);
    return delais(lieu.tours, lieu.groupes, lieu.bande, (minute) => foule(minute, vrais), vrais);
  });
  const lignes = lieu.groupes.map((g, i) => ({
    ...{ x: g.x, y: g.y, lieu: g.lieu },
    secondes: Math.round(Math.max(...parGraine.map((d) => d[i] ?? 0)) * 100) / 100,
  }));
  writeFileSync(DELAIS, `${JSON.stringify(lignes, null, 2)}\n`);
  return lignes.map((l) => `${l.lieu}: ${fr(l.secondes)} s`).join('\n');
}

let terrain: ReturnType<typeof preparerLieu> | undefined;

export async function simuler(options: Options): Promise<Releve> {
  terrain ??= preparerLieu();
  const lieu = await terrain;
  const { groupes, bande, bouche } = lieu;
  const { graine = GRAINE_DU_PLAN, cas = 'normal', de = 300 } = options;
  const { dt, foulePas, sonnette, oreille } = REGLAGES;
  const passants = lieu.foule(graine);
  const vrais: PlaceVraie[] = [];
  const pres: PlaceVraie[] = [];
  let minute = 4 * MINUTES_DU_JOUR + de;
  const fin = minute + (options.duree ?? options.jours * MINUTES_DU_JOUR);
  const c = new Circulation(lieu.tours, lieu.prevenir, lieu.zones, {
    bouche,
    gens(groupe) {
      const g = groupes[groupe];
      if (g === undefined) return false;
      const n = passants(minute, pres);
      return pres.slice(0, n).some((w) => Math.hypot(w.x - g.x, w.y - g.y) < sonnette.gens);
    },
  });
  const suivi = new Passants(bande);
  const joueurs =
    options.joueurs === 'aucun' ? null : new Joueurs(options.joueurs, lieu.tours, graine, bouche);
  const liste = joueurs?.liste ?? [];
  const r = vierge(options, graine, cas, lieu.groupes, lieu.prevenir);
  const attentes = new Map<number, { duree: number; texte: string }>();
  /** De l'arrêt en cours, les secondes dues à un joueur occupé: elles seules sortent des attentes. */
  const dues = new Map<number, { duree: number; texte: string }>();
  /** Arrêt dû à la scène qui fige l'heure: la ville entière s'arrête, ce n'est pas une attente. */
  const scene = new Map<number, number>();
  const devantJoueur = new Map<number, number>();
  const dernierTour = new Map<number, { t: number; s: number }>();
  const ligne = (longue: { duree: number; texte: string }): string =>
    `${longue.texte}, ${fr(longue.duree)} s`;
  const reparti = (numero: number): void => {
    const longue = attentes.get(numero);
    if (longue !== undefined) r.attentes.push(ligne(longue));
    const due = dues.get(numero);
    if (due !== undefined && due.duree > LONGUE) r.occupees.push(ligne(due));
    attentes.delete(numero);
    dues.delete(numero);
  };
  let special = Infinity;
  let faitLe = -1;
  let coups = 0;
  let demandes = 0;
  for (let pas = 0; minute < fin; pas++) {
    const jour = Math.floor(minute / MINUTES_DU_JOUR);
    const duJour = minute % MINUTES_DU_JOUR;
    if (cas !== 'normal' && duJour >= 1080 && faitLe !== jour) {
      faitLe = jour;
      special = c.temps + (cas === 'fige' ? 120 : 20);
    }
    const auPas = special === Infinity || c.temps >= special;
    if (auPas) special = Infinity;
    const fige = !auPas && cas === 'fige';
    minute += (dt / PAR_MINUTE) * (auPas ? 1 : cas === 'fige' ? 0 : 12);
    const fenetre = r.fenetres.find((f) => duJour >= f.de && duJour < f.de + 60);
    if (joueurs !== null) {
      joueurs.relaie(c.temps);
      joueurs.bouge(c.temps, c.voitures);
    }
    const t0 = performance.now();
    c.pas(minute, liste, auPas);
    if (c.temps > CHAUFFE) r.couts.push(performance.now() - t0);
    const quand = `jour ${String(jour)}, ${heure(duJour)}`;
    if (pas % foulePas === 0) {
      const n = passants(minute, vrais);
      suivi.releve(vrais, n, (g) => (c.passages[g]?.ferme ?? null) !== null, fige);
      releverFoule(r, fenetre, c, suivi, groupes, dt * foulePas);
      const rames = fenetre === undefined ? [] : lieu.rames(minute);
      CADRES.forEach((cadre, i) => {
        const vue = fenetre?.vues[i];
        if (vue !== undefined) regarder(cadre, vue, c.voitures, rames, dt * foulePas);
      });
    }
    releverContacts(r, c, liste);
    releverFiles(r, fenetre, c);
    for (const o of c.voitures) {
      const qui = `tour ${o.tour.id}${String(o.rang)}`;
      r.reposTrop = Math.max(r.reposTrop, o.appelee);
      const pause = o.tour.arrets[o.servi]?.pause ?? 0;
      if (o.arret >= 0) r.arretTrop = Math.max(r.arretTrop, o.arret - pause * REGLAGES.arret.long);
      if (o.immobile === 0) scene.delete(o.numero);
      else if (fige) scene.set(o.numero, (scene.get(o.numero) ?? 0) + dt);
      const immobile = o.immobile - (scene.get(o.numero) ?? 0);
      if (immobile > (r.pires.get(o.cause)?.duree ?? 0))
        (r.pires as Map<string, unknown>).set(o.cause, {
          duree: immobile,
          ou: `${quand}, ${lieuDe(o.x, o.y)}`,
        });
      if (fenetre !== undefined && immobile > fenetre.arret.duree)
        fenetre.arret = { duree: immobile, ou: lieuDe(o.x, o.y), cause: o.cause };
      if (o.immobile === 0) reparti(o.numero);
      const texte = (): string => `${quand}, ${qui}: ${o.cause}, ${lieuDe(o.x, o.y)}`;
      let due = dues.get(o.numero);
      if (o.occupee) {
        due ??= { duree: 0, texte: texte() };
        due.duree += dt;
        dues.set(o.numero, due);
        r.occupeePire = Math.max(r.occupeePire, due.duree);
      }
      const attente = immobile - (due?.duree ?? 0);
      r.attentePire = Math.max(r.attentePire, attente);
      if (attente > LONGUE)
        attentes.set(o.numero, {
          duree: attente,
          texte: attentes.get(o.numero)?.texte ?? texte(),
        });
      // Du premier arrêt devant un joueur jusqu'à ce que la route soit libre.
      const depuis = devantJoueur.get(o.numero);
      if (o.patience > 0) {
        if (depuis === undefined) devantJoueur.set(o.numero, c.temps);
        else if (c.temps - depuis > r.depasse.duree)
          r.depasse = { duree: c.temps - depuis, ou: `${quand}, ${qui}, ${lieuDe(o.x, o.y)}` };
      } else devantJoueur.delete(o.numero);
      const tour = dernierTour.get(o.numero);
      if (o.repos) dernierTour.delete(o.numero);
      else if (tour === undefined) dernierTour.set(o.numero, { t: c.temps, s: o.s });
      else {
        const duree = c.temps - tour.t;
        const fait = tour.s > o.s + o.tour.tour / 2;
        if (duree > r.tourLent.duree && (fait || duree > 600))
          r.tourLent = { duree, qui: `${quand}, ${qui}` };
        if (fait) tour.t = c.temps;
        tour.s = o.s;
      }
    }
    // Les sonnettes entendues du milieu de la place.
    const entendue = (o: { x: number; y: number }): boolean =>
      Math.hypot(o.x - oreille.x, o.y - oreille.y) <= sonnette.portee;
    for (; coups < c.sonnettes.length; coups++) {
      const o = c.sonnettes[coups];
      if (o === undefined || !entendue(o)) continue;
      if (fenetre !== undefined) fenetre.sonnettes++;
      const minuteLa = c.sonnettes.filter((q) => q.t <= o.t && o.t - q.t < 60 && entendue(q));
      r.minuteSonnettes = Math.max(r.minuteSonnettes, minuteLa.length);
    }
    for (; demandes < c.demandees.length; demandes++) {
      const o = c.demandees[demandes];
      if (o !== undefined && fenetre !== undefined && entendue(o)) fenetre.demandees++;
    }
  }
  for (const o of c.voitures) reparti(o.numero);
  r.coince = c.coince;
  r.retardPassant = suivi.plusLongRetard;
  r.fermeture = { duree: c.fermeture.duree, ou: groupes[c.fermeture.groupe]?.lieu ?? '' };
  r.couts.sort((a, b) => a - b);
  return r;
}

function vierge(
  options: Options,
  graine: number,
  cas: Cas,
  groupes: readonly Groupe[],
  prevenir: readonly number[],
): Releve {
  const rien = { duree: 0, ou: '' };
  return {
    titre: `graine ${String(graine)}, joueurs: ${options.joueurs}, heure: ${cas}, ${String(options.jours)} journée(s) de 24 h`,
    fenetres: options.heures.map((h) => ({
      ...{ de: h * 60, file: { voitures: 0, ou: '' }, arret: { ...rien, cause: '' } },
      ...{ amas: { nombre: 0, coin: 0, ou: '' }, attentePassant: 0 },
      ...{ sonnettes: 0, demandees: 0, secondes: 0, enService: 0, vues: CADRES.map(vueVierge) },
    })),
    ...{ occupees: [], occupeePire: 0, attentePire: 0 },
    ...{ attentes: [], pires: new Map(), contacts: 0, contactsJoueur: 0, plusPres: Infinity },
    ...{ pousse: 0, coince: 0, depasse: { ...rien }, arretTrop: 0, reposTrop: 0, boucles: 0 },
    ...{ file: { voitures: 0, ou: '' }, traverses: 0, traversesArret: 0, retardPassant: 0 },
    ...{ attentePassant: 0, fermeture: { ...rien }, minuteSonnettes: 0 },
    ...{ tourLent: { duree: 0, qui: '' }, couts: [], groupes, prevenir },
  };
}

export function heure(minute: number): string {
  const m = Math.floor(minute);
  return `${String(Math.floor(m / 60))} h ${String(m % 60).padStart(2, '0')}`;
}

/** Case de 0,5 m d'une bande de passage. */
const cle = (x: number, y: number): number => Math.floor(x * 2) * 10_000 + Math.floor(y * 2);

/**
 * Où la foule coupe les files: relevé sur une journée entière du jeu, jamais écrit à la main. Une
 * file qui passe et un groupe de passants qui la traversent font un passage; deux files coupées au même endroit
 * partagent le leur. Sa bande va d'un trottoir à l'autre: c'est là qu'on attend, pas au milieu.
 */
function trouverPassages(
  tours: readonly Tour[],
  zones: ReturnType<typeof lirePlanDesTours>['zones'],
  passants: (minute: number) => number,
  vrais: readonly PlaceVraie[],
  route: (x: number, y: number) => boolean,
): { groupes: Groupe[]; bandes: Map<number, number> } {
  const { portee } = REGLAGES.passage;
  const compte = new Map<number, number>();
  for (let minute = 300; minute < MINUTES_DU_JOUR; minute += 1) {
    const n = passants(4 * MINUTES_DU_JOUR + minute);
    for (let i = 0; i < n; i++) {
      const w = vrais[i];
      if (w === undefined || (w.moving ?? 1) < 0.5) continue;
      compte.set(cle(w.x, w.y), (compte.get(cle(w.x, w.y)) ?? 0) + 1);
    }
  }
  const pres = (x: number, y: number): number => {
    let n = 0;
    for (let dx = -portee; dx <= portee; dx += 0.5)
      for (let dy = -portee; dy <= portee; dy += 0.5)
        if (Math.hypot(dx, dy) <= portee) n += compte.get(cle(x + dx, y + dy)) ?? 0;
    return n;
  };
  const groupes: { x: number; y: number; lieu: string }[] = [];
  const bandes = new Map<number, number>();
  for (const tour of tours) {
    const passages: Passage[] = morceaux(tour, (x, y) => pres(x, y) >= 4, 2.5).map((m) => {
      const milieu = Math.round((m.de + m.a) / 2 / PAS);
      const n = tour.x.length;
      const x = tour.x[((milieu % n) + n) % n] ?? 0;
      const y = tour.y[((milieu % n) + n) % n] ?? 0;
      let groupe = groupes.findIndex((g) => Math.hypot(g.x - x, g.y - y) < 5);
      if (groupe < 0) groupe = groupes.push({ x, y, lieu: lieuDe(x, y) }) - 1;
      peindre(tour, m, groupe, bandes, route);
      return { de: m.de - 0.3, a: m.a + 0.3, groupe };
    });
    const siennes: (Morceau & { id: number })[] = zones.flatMap((z, id) =>
      morceauxDans(tour, z.rect).map((m) => ({ ...m, id })),
    );
    tour.blocs = lierBlocs(tour, siennes, passages);
  }
  return { groupes, bandes };
}

/**
 * Combien de temps avant une voiture prévenir la foule, par passage: ce que met le passant le plus
 * lent d'une journée entre son entrée dans la bande et sa sortie d'une file. Une donnée du plan, que
 * le jeu peut calculer une fois: l'hôte ne cherche toujours aucun passant.
 */
function delais(
  tours: readonly Tour[],
  groupes: readonly Groupe[],
  bande: (x: number, y: number) => number,
  passants: (minute: number) => number,
  vrais: readonly PlaceVraie[],
): number[] {
  const files = new Set<number>();
  for (const tour of tours)
    tour.x.forEach((x, i) => {
      const y = tour.y[i] ?? 0;
      const r = tour.largeur / 2 + 0.25;
      for (let dx = -r; dx <= r; dx += 0.25)
        for (let dy = -r; dy <= r; dy += 0.25)
          if (Math.hypot(dx, dy) <= r) files.add(cle(x + dx, y + dy));
    });
  const { prevenir, marge, plafond } = REGLAGES.passage;
  const pires = groupes.map(() => 0);
  const entres = new Map<number, { groupe: number; depuis: number }>();
  const parMinute = 125 / 60;
  for (let t = 0; t < (MINUTES_DU_JOUR - 300) * parMinute; t += 0.25) {
    const n = passants(4 * MINUTES_DU_JOUR + 300 + t / parMinute);
    for (let i = 0; i < n; i++) {
      const w = vrais[i];
      if (w === undefined) continue;
      const groupe = bande(w.x, w.y);
      const avant = entres.get(w.id);
      if (groupe < 0) {
        if (avant !== undefined) entres.delete(w.id);
        continue;
      }
      if (avant?.groupe !== groupe) entres.set(w.id, { groupe, depuis: t });
      else if (files.has(cle(w.x, w.y)))
        pires[groupe] = Math.max(pires[groupe] ?? 0, t - avant.depuis);
    }
  }
  return pires.map((p) => Math.min(plafond, Math.max(prevenir, p + marge)));
}

function peindre(
  tour: Tour,
  m: Morceau,
  groupe: number,
  bandes: Map<number, number>,
  route: (x: number, y: number) => boolean,
): void {
  const n = tour.x.length;
  const pas = tour.tour / n;
  for (let s = m.de; s <= m.a; s += 0.25) {
    const i = ((Math.round(s / pas) % n) + n) % n;
    const j = (i + 1) % n;
    const x = tour.x[i] ?? 0;
    const y = tour.y[i] ?? 0;
    const l = Math.hypot((tour.x[j] ?? 0) - x, (tour.y[j] ?? 0) - y) || 1;
    const nx = -((tour.y[j] ?? 0) - y) / l;
    const ny = ((tour.x[j] ?? 0) - x) / l;
    const rue = route(x, y);
    for (const cote of [-1, 1])
      for (let d = 0; d <= (rue ? 9 : 1.8); d += 0.25) {
        const px = x + nx * d * cote;
        const py = y + ny * d * cote;
        if (rue && !route(px, py)) break;
        if (!bandes.has(cle(px, py))) bandes.set(cle(px, py), groupe);
      }
  }
}

function releverFoule(
  r: Releve,
  f: Fenetre | undefined,
  c: Circulation,
  suivi: Passants,
  groupes: readonly Groupe[],
  dt: number,
): void {
  if (f !== undefined) f.secondes += dt;
  for (const o of c.voitures) {
    if (o.repos) continue;
    if (f !== undefined) f.enService += dt;
    for (const s of suivi.suivis.values()) {
      if (Math.abs(s.x - o.x) > 4 || Math.abs(s.y - o.y) > 4) continue;
      if (ecartCorps(o, s.x, s.y, 0) >= 0) continue;
      if (o.v > 0.05) r.traverses += dt;
      else r.traversesArret += dt;
    }
  }
  for (const [groupe, retenus] of suivi.retenus) {
    // Le coin le plus serré: ceux qui attendent à moins de 2 m les uns des autres.
    let coin = 0;
    for (const s of retenus) {
      r.attentePassant = Math.max(r.attentePassant, s.attente);
      if (f !== undefined) f.attentePassant = Math.max(f.attentePassant, s.attente);
      coin = Math.max(coin, retenus.filter((o) => Math.hypot(o.x - s.x, o.y - s.y) < 2).length);
    }
    if (f !== undefined && coin > f.amas.coin)
      f.amas = { nombre: retenus.length, coin, ou: groupes[groupe]?.lieu ?? '' };
  }
}

/** À chaque pas: deux voitures, ou une voiture qui roule et un joueur. */
function releverContacts(
  r: Releve,
  c: Circulation,
  joueurs: readonly { x: number; y: number }[],
): void {
  const { corps, dt } = REGLAGES;
  c.voitures.forEach((a, i) => {
    for (const b of c.voitures.slice(i + 1)) {
      if (Math.abs(a.x - b.x) > 7 || Math.abs(a.y - b.y) > 7) continue;
      const libre = ecart(a, b);
      r.plusPres = Math.min(r.plusPres, libre);
      if (libre < 0) r.contacts++;
    }
    if (a.v < 0.05) return;
    for (const j of joueurs) {
      if (ecartCorps(a, j.x, j.y, corps.joueur) > -0.02) continue;
      if (a.pousse) r.pousse += dt;
      else r.contactsJoueur++;
    }
  });
}

/** Les files: des voitures arrêtées l'une derrière l'autre, la première à son arrêt ou non. */
function releverFiles(r: Releve, f: Fenetre | undefined, c: Circulation): void {
  for (const o of c.voitures) {
    if (o.repos || o.immobile < 0.5) continue;
    let tete: Voiture = o;
    let n = 1;
    while (tete.derriere !== null && n <= c.voitures.length) {
      tete = tete.derriere;
      if (tete.v > 0.05) break;
      n++;
    }
    if (n > c.voitures.length) {
      r.boucles++;
      continue;
    }
    if (n > r.file.voitures) r.file = { voitures: n, ou: lieuDe(tete.x, tete.y) };
    if (f !== undefined && n > f.file.voitures)
      f.file = { voitures: n, ou: lieuDe(tete.x, tete.y) };
  }
}

const s = (n: number): string => `${fr(n)} s`;

/** Le relevé en français, à coller tel quel dans l'ADR ou un compte rendu. */
export function ecrire(r: Releve): string {
  const lignes = [
    `## ${r.titre}`,
    '',
    "| Heure | File, arrêts compris | Plus long arrêt en route | Même coin, au pire | Attente d'un passant | Sonnettes par minute (demandées) |",
    '|---|---|---|---|---|---|',
  ];
  for (const f of r.fenetres) {
    const minutes = Math.max(1e-9, f.secondes / 60);
    lignes.push(
      `| ${heure(f.de)} | ${String(f.file.voitures)}, ${f.file.ou} | ${s(f.arret.duree)}, ${f.arret.ou}, ${f.arret.cause} | ${String(f.amas.coin)} sur ${String(f.amas.nombre)}, ${f.amas.ou} | ${s(f.attentePassant)} | ${fr(f.sonnettes / minutes)} (${fr(f.demandees / minutes)}) |`,
    );
  }
  lignes.push(
    '',
    '| Dans le cadre (14 m) | ' + CADRES.map((c) => c.nom).join(' | ') + ' |',
    '|---|' + CADRES.map(() => '---|').join(''),
  );
  for (const f of r.fenetres)
    lignes.push(
      `| ${heure(f.de)}: roule (voitures seules), plus long vide | ${f.vues.map((v) => `${String(Math.round((100 * v.roule) / v.total))} % (${String(Math.round((100 * v.voiture) / v.total))}), ${String(Math.round(v.vide))} s`).join(' | ')} |`,
    );
  const pas = (part: number): string =>
    (r.couts[Math.floor(r.couts.length * part)] ?? 0).toFixed(3);
  lignes.push(
    '',
    `- Attentes de plus de 45 s: ${String(r.attentes.length)}, ${s(r.attentePire)} au pire. Le plus long arrêt, par cause: ${[...r.pires].map(([cause, p]) => `${cause} ${s(p.duree)} (${p.ou})`).join('; ')}.`,
    ...r.attentes.slice(0, 8).map((a) => `  - ${a}`),
    ...(r.occupees.length === 0
      ? []
      : [
          `- Temps dû à un joueur occupé resté sur la file, compté à part: ${String(r.occupees.length)} fois plus de 45 s, ${s(r.occupeePire)} au pire.`,
        ]),
    `- Contacts, à chaque pas: ${String(r.contacts)} entre voitures (au plus près ${r.plusPres.toFixed(2)} m), ${String(r.contactsJoueur)} avec un joueur. File la plus longue: ${String(r.file.voitures)}, ${r.file.ou}. Attentes en rond: ${String(r.boucles)}.`,
    `- Devant un joueur: route libre en ${s(r.depasse.duree)} au pire (${r.depasse.ou}); poussé ${s(r.pousse)}, coincé ${s(r.coince)} en tout.`,
    `- Passants traversés: ${s(r.traverses)} par une voiture qui roule, ${s(r.traversesArret)} par une voiture arrêtée. Attente au pire ${s(r.attentePassant)}, retard au pire ${fr(r.retardPassant)} m. Plus longue fermeture: ${s(r.fermeture.duree)}, ${r.fermeture.ou}.`,
    `- Au-delà du double d'un arrêt: ${s(r.arretTrop)}. Appelée sans pouvoir quitter sa place: ${s(r.reposTrop)}. Tour le plus lent: ${s(r.tourLent.duree)} (${r.tourLent.qui}).`,
    `- Sonnettes, la pire minute sur la place: ${String(r.minuteSonnettes)}.`,
    `- Hôte, par pas, sur cette machine: moitié sous ${pas(0.5)} ms, 99 % sous ${pas(0.99)}, 99,9 % sous ${pas(0.999)}; les cinq pires: ${r.couts
      .slice(-5)
      .map((d) => d.toFixed(1))
      .join(', ')} ms.`,
  );
  return lignes.join('\n');
}
