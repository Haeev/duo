/**
 * Une ou plusieurs journées d'Hautefonte, voitures et vraie foule du jeu, et ce qu'on y relève.
 * Chaque journée part de 5 h, une heure avant les premiers départs, pour que les tours se mettent en
 * place d'eux-mêmes.
 */
import type { PlaceContent } from '../../src/donnees/charger.ts';
import { chargerContexte, dossierPlan, lirePlan } from '../lieu/source.ts';
import { fabriquer } from '../lieu/chaine.ts';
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
import { Circulation, ecart, type Joueur, type Voiture } from './voitures.ts';

const LIEU = 'hautefonte';
const GRAINE = 7;
const MINUTES_DU_JOUR = 1440;

export interface Fenetre {
  readonly de: number;
  readonly file: { voitures: number; ou: string; duree: number };
  readonly arret: { duree: number; ou: string; cause: string };
  readonly attenteBloc: number;
  readonly amas: { nombre: number; coin: number; profondeur: number; duree: number; ou: string };
  readonly attentePassant: number;
  sonnettes: number;
  brutes: number;
  secondes: number;
  /** Voitures en service, relevées à chaque instant. */
  enService: number;
  immobiles: number;
  traverses: number;
  /** Les mêmes, dans une voiture arrêtée sur le passage. */
  traversesArret: number;
  tours: number;
}

export interface Groupe {
  readonly x: number;
  readonly y: number;
  readonly lieu: string;
}

export interface Releve {
  readonly fenetres: Fenetre[];
  readonly msMoyen: number;
  readonly msCentile: number;
  readonly msPire: number;
  readonly retardPassant: number;
  /** Attentes de plus de 45 s hors arrêt et repos, sans le temps dû à un joueur occupé. */
  readonly blocages: string[];
  /** Attentes de plus de 45 s dues de proche en proche à un joueur occupé. */
  readonly occupes: number;
  /** Le plus long de toute la journée, par cause. */
  readonly pires: ReadonlyMap<string, { duree: number; ou: string }>;
  readonly groupes: readonly Groupe[];
  readonly prevenir: readonly number[];
  readonly chevauchements: number;
}

export interface Options {
  readonly jours: number;
  readonly heures: readonly number[];
  readonly joueurs: 'aucun' | 'plantes' | 'occupes';
  /** Une partie de la journée seulement (minutes), pour un essai court. */
  readonly de?: number;
  readonly a?: number;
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
  const fab = await fabriquer(lirePlan(dossierPlan(LIEU)), chargerContexte(LIEU));
  if (fab.rapport.erreurs.length > 0) throw new Error(fab.rapport.erreurs.join('\n'));
  const lire = (nom: string): unknown => JSON.parse(fab.fichiers.get(nom) ?? 'null');
  const [{ MapSchema }, { CrowdSchema }, { crowdSolids }, v] = await Promise.all([
    import('../../src/donnees/schemas/lieu.ts'),
    import('../../src/donnees/schemas/foule.ts'),
    import('../../src/simulation/foule/carte.ts'),
    import('valibot'),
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

export async function simuler(options: Options): Promise<Releve> {
  const place = await charger();
  const [{ prepareCrowd, crowdAtTime }, { crowdGround, groundAt, GROUND }] = await Promise.all([
    import('../../src/simulation/foule/index.ts'),
    import('../../src/simulation/foule/carte.ts'),
  ]);
  const SECONDES_PAR_HEURE = 125;
  const parMinute = SECONDES_PAR_HEURE / 60;
  const foule = prepareCrowd(place, GRAINE, SECONDES_PAR_HEURE);
  if (foule === null) throw new Error('lieu sans foule');
  const sol = crowdGround(place.map, place.crowdSolids);
  const route = (x: number, y: number): boolean => (groundAt(sol, x, y) & GROUND.road) !== 0;
  const plan = lirePlanDesTours();
  const tours = preparer(plan);
  const partout = { minX: -1e4, minY: -1e4, maxX: 1e4, maxY: 1e4 };
  const vrais: PlaceVraie[] = [];
  const passants = (minute: number): number =>
    crowdAtTime(foule, minute, partout, vrais as never[], 2000);

  const { groupes, bandes } = trouverPassages(tours, plan.zones, passants, vrais, route);
  const bande = (x: number, y: number): number => bandes.get(cle(x, y)) ?? -1;

  const prevenir = delais(tours, groupes, bande, passants, vrais);
  const fenetres: Fenetre[] = options.heures.map((h) => vierge(h * 60));
  const durees: number[] = [];
  const blocages: string[] = [];
  const dehors = new Set<string>();
  const pires = new Map<string, { duree: number; ou: string }>();
  let retardPassant = 0;
  let chevauchements = 0;
  const { dt, foulePas } = REGLAGES;
  for (let jour = 4; jour < 4 + options.jours; jour++) {
    const debut = options.de ?? 300;
    const c = new Circulation(tours, prevenir, plan.zones.length);
    const suivi = new Passants(bande);
    const joueurs = lesJoueurs(options.joueurs, tours, jour);
    const signales = new Set<number>();
    let fenetre: Fenetre | undefined;
    const lieux = groupes.map(() => -99);
    const recentes: number[] = [];
    c.sonne = (voiture, groupe) => {
      if (fenetre === undefined) return;
      const { oreille, sonnette } = REGLAGES;
      if (Math.hypot(voiture.x - oreille.x, voiture.y - oreille.y) > sonnette.portee) return;
      fenetre.brutes++;
      // Elle ne sonne que pour quelqu'un, et pas deux fois de suite au même endroit.
      if (groupe >= 0) {
        const pres = [...suivi.suivis.values()].some((s) => versLaBande(s, groupe, bande));
        if (!pres || c.temps - (lieux[groupe] ?? 0) < sonnette.lieu) return;
        // Le plafond de la place: une de plus dans la minute se tait, le cocher lève la main.
        while (recentes[0] !== undefined && c.temps - recentes[0] > 60) recentes.shift();
        if (recentes.length >= sonnette.parMinute) return;
        lieux[groupe] = c.temps;
      }
      if (c.temps - voiture.derniereSonnette < sonnette.voiture) return;
      voiture.derniereSonnette = c.temps;
      recentes.push(c.temps);
      fenetre.sonnettes++;
    };
    const fin = Math.round((((options.a ?? MINUTES_DU_JOUR) - debut) * parMinute) / dt);
    let filePrecedente = new Map<number, number>();
    for (let pas = 0; pas < fin; pas++) {
      const minute = debut + (pas * dt) / parMinute;
      fenetre = fenetres.find((f) => minute >= f.de && minute < f.de + 60);
      if (joueurs !== null) joueurs.bouge(c.temps);
      const t0 = performance.now();
      c.pas(minute, joueurs?.liste ?? []);
      const cout = performance.now() - t0;
      if (fenetre !== undefined) durees.push(cout);
      if (pas % foulePas === 0) {
        const n = passants(jour * MINUTES_DU_JOUR + minute);
        suivi.releve(vrais, n, (g) => (c.passages[g]?.ferme ?? null) !== null);
        if (fenetre !== undefined) {
          relever(fenetre, c, suivi, groupes, dt * foulePas);
          filePrecedente = releverFile(fenetre, c, filePrecedente, dt * foulePas);
        }
      }
      for (const o of c.voitures) {
        const reste = o.immobile - o.pourOccupe;
        if (reste > (pires.get(o.cause)?.duree ?? 0))
          pires.set(o.cause, { duree: reste, ou: `${heure(minute)}, ${lieuDe(o.x, o.y)}` });
        if (o.pourOccupe > 45)
          dehors.add([jour, o.numero, Math.round((pas * dt - o.immobile) / 5)].join(' '));
        if (reste > 45 && !signales.has(o.numero)) {
          signales.add(o.numero);
          blocages.push(
            `jour ${String(jour)}, ${heure(minute)}, tour ${o.tour.id}${String(o.rang)}: ${o.cause}, ${lieuDe(o.x, o.y)}`,
          );
        }
        if (o.immobile === 0) signales.delete(o.numero);
      }
      if (pas % 30 === 0) chevauchements += touchent(c.voitures);
    }
    retardPassant = Math.max(retardPassant, suivi.plusLongRetard);
  }
  durees.sort((a, b) => a - b);
  return {
    fenetres,
    msMoyen: durees.reduce((s, d) => s + d, 0) / Math.max(1, durees.length),
    msCentile: durees[Math.floor(durees.length * 0.99)] ?? 0,
    msPire: durees[durees.length - 1] ?? 0,
    ...{ retardPassant, blocages, pires, occupes: dehors.size, groupes, prevenir, chevauchements },
  };
}

const vierge = (de: number): Fenetre => ({
  de,
  file: { voitures: 0, ou: '', duree: 0 },
  arret: { duree: 0, ou: '', cause: '' },
  attenteBloc: 0,
  amas: { nombre: 0, coin: 0, profondeur: 0, duree: 0, ou: '' },
  attentePassant: 0,
  ...{
    sonnettes: 0,
    brutes: 0,
    secondes: 0,
    enService: 0,
    immobiles: 0,
    traverses: 0,
    traversesArret: 0,
    tours: 0,
  },
});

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

function versLaBande(
  s: { x: number; y: number; retenu: boolean },
  groupe: number,
  bande: (x: number, y: number) => number,
): boolean {
  if (bande(s.x, s.y) === groupe) return true;
  for (const [dx, dy] of [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ] as const)
    if (bande(s.x + dx, s.y + dy) === groupe) return true;
  return false;
}

function relever(
  f: Fenetre,
  c: Circulation,
  suivi: Passants,
  groupes: readonly Groupe[],
  dt: number,
): void {
  f.secondes += dt;
  for (const o of c.voitures) {
    if (o.repos) continue;
    f.enService += dt;
    if (o.immobile > 0) f.immobiles += dt;
    if (o.immobile > f.arret.duree)
      Object.assign(f.arret, { duree: o.immobile, ou: lieuDe(o.x, o.y), cause: o.cause });
    const { longueur, largeur } = o.tour;
    for (const s of suivi.suivis.values()) {
      const dx = s.x - o.x;
      const dy = s.y - o.y;
      if (
        Math.abs(dx * o.ux + dy * o.uy) < longueur / 2 &&
        Math.abs(dy * o.ux - dx * o.uy) < largeur / 2
      )
        if (o.v > 0.05) f.traverses += dt;
        else f.traversesArret += dt;
    }
  }
  for (const [groupe, retenus] of suivi.retenus) {
    // Le coin le plus serré: ceux qui attendent à moins de 2 m les uns des autres, et la largeur
    // de trottoir qu'ils prennent en se tenant côte à côte le long de la bordure.
    let coin = 0;
    for (const s of retenus) {
      (f as { attentePassant: number }).attentePassant = Math.max(f.attentePassant, s.attente);
      coin = Math.max(coin, retenus.filter((o) => Math.hypot(o.x - s.x, o.y - s.y) < 2).length);
    }
    const profondeur = (coin * REGLAGES.corps.surface) / REGLAGES.corps.bord;
    if (retenus.length > f.amas.nombre)
      Object.assign(f.amas, {
        nombre: retenus.length,
        coin,
        profondeur,
        ou: groupes[groupe]?.lieu ?? '',
      });
    if (groupes[groupe]?.lieu === f.amas.ou)
      f.amas.duree = Math.max(f.amas.duree, ...retenus.map((s) => s.attente));
  }
}

/** Les files: des voitures immobiles l'une derrière l'autre, hors arrêt et repos. */
function releverFile(
  f: Fenetre,
  c: Circulation,
  avant: Map<number, number>,
  dt: number,
): Map<number, number> {
  const arretees = c.voitures.filter((o) => !o.repos && o.immobile > 0.5);
  const maintenant = new Map<number, number>();
  for (const tete of arretees.filter((o) => o.cause !== 'voiture')) {
    const file = [tete];
    // La file s'allonge pendant qu'on la parcourt: celle de derrière la dernière compte aussi.
    for (const devant of file)
      for (const o of arretees)
        if (
          !file.includes(o) &&
          o.cause === 'voiture' &&
          Math.hypot(o.x - devant.x, o.y - devant.y) < 9
        )
          file.push(o);
    const duree = (avant.get(tete.numero) ?? 0) + dt;
    maintenant.set(tete.numero, duree);
    if (file.length > f.file.voitures)
      Object.assign(f.file, { voitures: file.length, ou: lieuDe(tete.x, tete.y), duree });
    else if (file.length === f.file.voitures && duree > f.file.duree) f.file.duree = duree;
  }
  return maintenant;
}

function touchent(voitures: readonly Voiture[]): number {
  let n = 0;
  voitures.forEach((a, i) => {
    for (const b of voitures.slice(i + 1)) if (ecart(a, b) < 0) n++;
  });
  return n;
}

/** Deux joueurs qui se plantent sur une file, une minute et demie, puis vont ailleurs. */
function lesJoueurs(
  sorte: Options['joueurs'],
  tours: readonly Tour[],
  jour: number,
): { liste: Joueur[]; bouge: (t: number) => void } | null {
  if (sorte === 'aucun') return null;
  let graine = jour * 7919;
  const hasard = (): number => {
    graine = (Math.imul(graine, 1103515245) + 12345) >>> 0;
    return (graine >>> 8) / 0x1000000;
  };
  const liste: Joueur[] = [0, 1].map(() => ({ x: 0, y: 0, occupe: sorte === 'occupes' }));
  const jusque = [0, 0];
  return {
    liste,
    bouge(t) {
      liste.forEach((j, k) => {
        if (t < (jusque[k] ?? 0)) return;
        jusque[k] = t + 60 + hasard() * 60;
        const tour = tours[Math.floor(hasard() * 3)];
        if (tour === undefined) return;
        const i = Math.floor(hasard() * tour.x.length);
        j.x = tour.x[i] ?? 0;
        j.y = tour.y[i] ?? 0;
      });
    },
  };
}

/** Le relevé en français, à coller dans un compte rendu. */
export function ecrire(r: Releve): string {
  const lignes = [
    '| Heure | Plus longue file | Plus long arrêt | Passants au bord, au pire | Attente au pire d’un passant | Sonnettes par minute, de la place (sans la règle) | Voitures à l’arrêt en route |',
    '|---|---|---|---|---|---|---|',
  ];
  for (const f of r.fenetres) {
    const minutes = Math.max(1e-9, f.secondes / 60);
    lignes.push(
      `| ${heure(f.de)} | ${String(f.file.voitures)}, ${fr(f.file.duree)} s, ${f.file.ou} | ${fr(f.arret.duree)} s, ${f.arret.ou}, ${f.arret.cause} | ${String(f.amas.nombre)}, dont ${String(f.amas.coin)} au même coin sur ${fr(f.amas.profondeur)} m, ${fr(f.amas.duree)} s, ${f.amas.ou} | ${fr(f.attentePassant)} s | ${fr(f.sonnettes / minutes)} (${fr(f.brutes / minutes)}) | ${fr((100 * f.immobiles) / Math.max(1e-9, f.enService))} % |`,
    );
  }
  lignes.push(
    '',
    `Hôte, par pas: ${r.msMoyen.toFixed(3)} ms en moyenne, 99 pas sur 100 sous ${r.msCentile.toFixed(3)} ms, ${r.msPire.toFixed(2)} ms au pire.`,
    `Passants traversés: ${r.fenetres.map((f) => `${heure(f.de)} ${fr(f.traverses)} s`).join(', ')}; par une voiture arrêtée: ${r.fenetres.map((f) => `${fr(f.traversesArret)} s`).join(', ')}. Plus long retard d’un passant: ${fr(r.retardPassant)} m.`,
    `Voitures qui se touchent: ${String(r.chevauchements)} relevé(s). Arrêts de plus de 45 s: ${String(r.blocages.length)}, plus ${String(r.occupes)} dus à un joueur occupé.`,
    `Le plus long de la journée, par cause, sans le temps dû à un joueur occupé: ${[...r.pires].map(([cause, p]) => `${cause} ${fr(p.duree)} s (${p.ou})`).join('; ')}.`,
    ...r.blocages.slice(0, 12).map((b) => `- ${b}`),
    '',
    `Passages trouvés (${String(r.groupes.length)}), et délai: ${r.groupes.map((g, i) => `${g.lieu} ${fr(r.prevenir[i] ?? 0)} s`).join('; ')}.`,
  );
  return lignes.join('\n');
}
