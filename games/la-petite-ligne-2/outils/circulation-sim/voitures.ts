/**
 * Les voitures, comme l'hôte les ferait rouler (ADR 0026, amendement proposé): chacune a sa place
 * sur son tour, une allure, un service. Elle cède aux joueurs, à la voiture de devant, et n'entre
 * dans un bloc (zones et passages) que si elle l'obtient tout entier, sortie comprise. Les passants
 * n'y entrent pour rien: ils sont prévenus par les passages fermés.
 */
import { boucle, pointDe, type Bloc, type Tour } from './plan.ts';
import { REGLAGES } from './reglages.ts';

export interface Joueur {
  x: number;
  y: number;
  /** Dialogue, geste ou scène, resté sur la file: on ne le pousse ni ne le presse. */
  occupe?: boolean;
}

/** Un endroit où elle quitte sa file: arrêt en retrait ou place de repos. */
interface Retrait {
  readonly a: number;
  readonly retrait: number;
}

export type Cause = 'rien' | 'voiture' | 'joueur' | 'bloc' | 'prevenir' | 'heure';

export interface Voiture {
  readonly tour: Tour;
  readonly rang: number;
  readonly numero: number;
  s: number;
  v: number;
  /** Au repos à sa place, hors de la file; et depuis quand son service l'appelle (s). */
  repos: boolean;
  appelee: number;
  /** Arrêt servi le plus récent, et depuis quand elle y est (s), -1: elle roule. */
  servi: number;
  arret: number;
  /** Où elle se range ou d'où elle sort: son écart à la file ne dépend que de sa place. */
  readonly retraits: Retrait[];
  /** Bloc tenu, et depuis quand elle attend le suivant (s). */
  tient: Bloc | null;
  attend: number;
  barree: boolean;
  /** Temps immobile hors arrêt et repos (s), pourquoi, et derrière qui. */
  immobile: number;
  cause: Cause;
  derriere: Voiture | null;
  /** Secondes arrêtée par des joueurs, elle avance quand même, et mètres faits depuis le dernier. */
  patience: number;
  pousse: boolean;
  seule: number;
  /** Depuis quand aucun joueur ne la gêne (s). */
  absent: number;
  /** Mètres faits d'affilée derrière un joueur qui marche devant elle. */
  suivi: number;
  /** À ce pas, un joueur occupé l'arrête, lui-même ou de proche en proche. */
  occupee: boolean;
  /** À l'arrêt, son temps est fait, mais elle y reste. */
  retenue: boolean;
  derniereSonnette: number;
  x: number;
  y: number;
  ux: number;
  uy: number;
}

type Gabarit = Pick<Voiture, 'tour' | 'x' | 'y' | 'ux' | 'uy'>;

/** Un passage vu par les piétons. */
export interface EtatPassage {
  par: Voiture | null;
  /** Combien de temps avant elle la foule est prévenue (s). */
  readonly prevenir: number;
  /** Fermé depuis (s de simulation), `null`: ouvert. */
  ferme: number | null;
  ouvert: number;
  /** Début de la fermeture en cours, relais compris, et jusqu'à quand on l'offre à la suivante. */
  debut: number;
  relais: number;
  derniereSonnette: number;
}

/** Ce que l'hôte demande au lieu, sans jamais tenir un passant. */
export interface Lieu {
  /** Quelqu'un près de ce passage, à cette heure: la foule est une fonction de l'heure. */
  readonly gens: (groupe: number) => boolean;
  /** Un joueur ne peut pas être poussé là: mur, meuble. */
  readonly bouche: (x: number, y: number) => boolean;
}

const avantDe = (t: Tour, de: number, a: number): number => boucle(a - de, t.tour);
const point = { x: 0, y: 0 };
const loin = { x: 0, y: 0 };

/** Mètres libres entre deux gabarits orientés. */
export function ecart(a: Gabarit, b: Gabarit): number {
  let pire = -Infinity;
  for (const [p, q] of [
    [a, b],
    [b, a],
  ] as const) {
    const c = Math.abs(p.ux * q.ux + p.uy * q.uy);
    const t = Math.abs(p.ux * q.uy - p.uy * q.ux);
    const long = Math.abs((q.x - p.x) * p.ux + (q.y - p.y) * p.uy);
    const travers = Math.abs((q.x - p.x) * p.uy - (q.y - p.y) * p.ux);
    pire = Math.max(
      ...[pire, long - p.tour.longueur / 2 - (q.tour.longueur * c + q.tour.largeur * t) / 2],
      travers - p.tour.largeur / 2 - (q.tour.longueur * t + q.tour.largeur * c) / 2,
    );
  }
  return pire;
}

/** Mètres libres entre un gabarit et un corps rond de rayon `rayon`. */
export function ecartCorps(c: Gabarit, x: number, y: number, rayon: number): number {
  const long = Math.abs((x - c.x) * c.ux + (y - c.y) * c.uy) - c.tour.longueur / 2;
  const cote = Math.abs((y - c.y) * c.ux - (x - c.x) * c.uy) - c.tour.largeur / 2;
  return long <= 0 || cote <= 0 ? Math.max(long, cote) - rayon : Math.hypot(long, cote) - rayon;
}

export class Circulation {
  readonly voitures: Voiture[] = [];
  readonly passages: EtatPassage[];
  readonly zones: (Voiture | null)[];
  /** Les coups de sonnette: quand et où. L'hôte les envoie, les deux machines les jouent. */
  readonly sonnettes: { t: number; x: number; y: number }[] = [];
  /** Coups demandés, avant les règles. */
  demandees: { t: number; x: number; y: number }[] = [];
  /** La plus longue fermeture d'un passage (s), et où. */
  fermeture = { duree: 0, groupe: -1 };
  /** Secondes où un joueur coincé a glissé le long d'une voiture, faute de côté libre. */
  coince = 0;
  temps = 0;
  /** Où et quand une voiture a dû pousser quelqu'un: les suivantes n'y repaient pas toute sa patience. */
  private averti = { x: 0, y: 0, t: -Infinity };
  /** Depuis quand l'heure ne va plus à son pas (figée, ou qui file), `null`: elle y va. */
  private horsPas: number | null = null;

  constructor(
    tours: readonly Tour[],
    prevenir: readonly number[],
    zones: number,
    private readonly lieu: Lieu,
  ) {
    this.passages = prevenir.map((delai) => ({
      ...{ prevenir: delai, par: null, ferme: null },
      ...{ ouvert: -99, debut: 0, relais: -1, derniereSonnette: -99 },
    }));
    this.zones = Array.from({ length: zones }, () => null);
    // Une seule règle de naissance (chargement, voyage, nuit sautée): chacune à sa place de repos.
    // Celles que l'heure appelle en partent quand la file est libre: jamais dans un bloc.
    for (const tour of tours)
      for (let rang = 0; rang < tour.voitures; rang++) {
        const place = tour.repos[rang];
        const voiture: Voiture = {
          ...{ tour, rang, numero: this.voitures.length, v: 0, servi: -1, arret: -1, tient: null },
          ...{ s: place?.a ?? 0, repos: true, appelee: 0, retraits: [] },
          ...{
            attend: 0,
            barree: false,
            immobile: 0,
            cause: 'rien',
            derriere: null,
            derniereSonnette: -99,
          },
          ...{
            patience: 0,
            pousse: false,
            seule: 0,
            absent: 0,
            suivi: 0,
            occupee: false,
            retenue: false,
            x: 0,
            y: 0,
            ux: 0,
            uy: 1,
          },
        };
        if (place !== undefined) voiture.retraits.push(place);
        this.poser(voiture);
        this.voitures.push(voiture);
      }
  }

  service(tour: Tour, rang: number, minute: number): boolean {
    let combien = 0;
    for (const [de, n] of tour.heures) if (minute >= de) combien = n;
    return combien > rang;
  }

  /** Son écart à la file (m, à droite) à la place `s`: une fonction de la place, sans saut. */
  private ecartFile(c: Voiture, s: number): number {
    const portee = REGLAGES.voiture.ranger * c.tour.longueur;
    let total = 0;
    for (const r of c.retraits) {
      const d = boucle(s - r.a + c.tour.tour / 2, c.tour.tour) - c.tour.tour / 2;
      const u = 1 - Math.abs(d) / portee;
      if (u > 0) total += r.retrait * u * u * (3 - 2 * u);
    }
    return total;
  }

  /** Où passe son milieu à la place `s`, écart compris. */
  private chemin(c: Voiture, s: number, sortie: { x: number; y: number }): void {
    const cote = c.retraits.length === 0 ? 0 : this.ecartFile(c, s);
    if (cote === 0) {
      pointDe(c.tour, s, sortie);
      return;
    }
    pointDe(c.tour, s + 0.5, sortie);
    const { x: ax, y: ay } = sortie;
    pointDe(c.tour, s - 0.5, sortie);
    const l = Math.hypot(ax - sortie.x, ay - sortie.y) || 1;
    const nx = -(ay - sortie.y) / l;
    const ny = (ax - sortie.x) / l;
    pointDe(c.tour, s, sortie);
    sortie.x += nx * cote;
    sortie.y += ny * cote;
  }

  private gabaritA(
    c: Voiture,
    s: number,
    g: { x: number; y: number; ux: number; uy: number },
  ): void {
    this.chemin(c, s + 0.5, loin);
    const { x: ax, y: ay } = loin;
    this.chemin(c, s - 0.5, loin);
    const l = Math.hypot(ax - loin.x, ay - loin.y) || 1;
    g.ux = (ax - loin.x) / l;
    g.uy = (ay - loin.y) / l;
    this.chemin(c, s, loin);
    g.x = loin.x;
    g.y = loin.y;
  }

  private poser(c: Voiture): void {
    this.gabaritA(c, c.s, c);
  }

  /** Rangée hors de la file: on peut la dépasser. */
  private rangee(c: Voiture): boolean {
    return c.repos || (c.arret >= 0 && Math.abs(this.ecartFile(c, c.s)) > 1.5);
  }

  /** Mètres libres sur son chemin jusqu'à la première voiture, `Infinity`: personne. */
  private devant(c: Voiture, depuis: number, jusque: number, qui: Voiture[] | null): number {
    const { travers } = REGLAGES.voiture;
    let mieux = Infinity;
    for (const o of this.voitures) {
      if (o === c || this.rangee(o)) continue;
      if (Math.abs(o.x - c.x) > jusque + 14 || Math.abs(o.y - c.y) > jusque + 14) continue;
      const demi = o.tour.longueur / 2 - 0.4;
      // Elle se range ou repart: sa place sur la file reste à elle, qui la suit ne vient pas à sa hauteur.
      let vx = 0;
      let vy = 0;
      const suit = o.tour === c.tour && avantDe(c.tour, c.s, o.s) < jusque + o.tour.longueur;
      if (o.retraits.length > 0 && o.arret < 0 && c.retraits.length === 0 && suit) {
        pointDe(o.tour, o.s, point);
        vx = point.x - o.x;
        vy = point.y - o.y;
      }
      for (let d = depuis; d <= jusque && d < mieux; d += 0.5) {
        this.chemin(c, c.s + d, point);
        let touche = false;
        for (const k of [-1, -0.33, 0.33, 1]) {
          const dx = o.x + o.ux * demi * k - point.x;
          const dy = o.y + o.uy * demi * k - point.y;
          if (dx * dx + dy * dy < travers * travers) touche = true;
          else if (vx !== 0 || vy !== 0) {
            const ex = dx + vx;
            const ey = dy + vy;
            if (ex * ex + ey * ey < travers * travers) touche = true;
          }
        }
        if (!touche) continue;
        mieux = d;
        if (qui !== null) qui[0] = o;
        break;
      }
    }
    return mieux;
  }

  /** Un joueur qu'elle peut pousser est-il encore dans sa caisse ? */
  private dedans(c: Voiture, joueurs: readonly Joueur[]): boolean {
    return joueurs.some(
      (j) =>
        j.occupe !== true &&
        Math.hypot(j.x - c.x, j.y - c.y) < 5 &&
        ecartCorps(c, j.x, j.y, REGLAGES.corps.joueur) < -0.02,
    );
  }

  /** Le joueur occupé, qu'on ne pousse pas, que son prochain pas toucherait. */
  private balaie(c: Voiture, joueurs: readonly Joueur[]): Joueur | null {
    const { essai } = this;
    const pres = joueurs.filter((j) => j.occupe === true && Math.hypot(j.x - c.x, j.y - c.y) < 5);
    if (pres.length === 0) return null;
    essai.tour = c.tour;
    this.gabaritA(c, c.s + (c.v * c.v) / (2 * REGLAGES.voiture.freine) + 0.05, essai);
    return (
      pres.find((j) => {
        const apres = ecartCorps(essai, j.x, j.y, REGLAGES.corps.joueur);
        return apres < 0 && apres < ecartCorps(c, j.x, j.y, REGLAGES.corps.joueur);
      }) ?? null
    );
  }

  private readonly essai = { tour: null as unknown as Tour, x: 0, y: 0, ux: 0, uy: 1 };

  /**
   * Son gabarit, là où elle s'arrêterait, toucherait-il une autre ? `devant` suit l'axe du chemin:
   * il ne voit pas le flanc de celle qu'on double en tournant.
   */
  private accroche(c: Voiture): boolean {
    const { essai } = this;
    essai.tour = c.tour;
    this.gabaritA(c, c.s + (c.v * c.v) / (2 * REGLAGES.voiture.freine) + 0.15, essai);
    for (const o of this.voitures) {
      if (o === c || o.repos || Math.hypot(o.x - c.x, o.y - c.y) > 12) continue;
      const apres = ecart(essai, o);
      // S'en éloigner reste permis, sinon deux voitures trop proches ne se quitteraient plus.
      if (apres < 0.2 && apres < ecart(c, o)) return true;
    }
    return false;
  }

  /** Le premier joueur sur son chemin, entre `de` et `a` mètres de son milieu. */
  private joueurSur(
    c: Voiture,
    joueurs: readonly Joueur[],
    de: number,
    a: number,
  ): { d: number; joueur: Joueur | null } {
    let mieux = Infinity;
    let qui: Joueur | null = null;
    const { essai } = this;
    essai.tour = c.tour;
    const demi = c.tour.longueur / 2;
    for (const j of joueurs) {
      if (Math.hypot(j.x - c.x, j.y - c.y) > a + 3) continue;
      for (let d = de; d <= a && d < mieux; d += 0.5) {
        // Son gabarit quand son nez y sera: en tournant, le coin de l'avant balaie plus large que
        // l'axe. Qui est déjà le long de son flanc ne l'arrête pas.
        this.gabaritA(c, c.s + d - demi, essai);
        if (ecartCorps(essai, j.x, j.y, REGLAGES.corps.joueur) > 0.05) continue;
        if ((j.x - essai.x) * essai.ux + (j.y - essai.y) * essai.uy < demi - 1) continue;
        mieux = d;
        qui = j;
      }
    }
    return { d: mieux, joueur: qui };
  }

  private libre(c: Voiture, bloc: Bloc): boolean {
    for (const zone of bloc.zones) if ((this.zones[zone.id] ?? null) !== null) return false;
    for (const p of bloc.passages) {
      const etat = this.passages[p.groupe];
      if (etat?.par !== null) return false;
      // Les piétons ont leurs secondes, sauf devant une voiture qui attend depuis longtemps.
      const { pietons, convoiLong } = REGLAGES.passage;
      if (
        etat.relais < this.temps &&
        this.temps - etat.ouvert < pietons &&
        c.immobile < convoiLong.attend
      )
        return false;
    }
    // Premier arrivé, premier servi: personne n'attend depuis plus longtemps la même chose.
    for (const o of this.voitures) {
      if (o === c || o.barree || o.attend <= c.attend || o.tient !== null) continue;
      if (this.partage(o, bloc)) return false;
    }
    // Au-delà du bloc, une voiture qui roule lui fait sa place: seule une voiture arrêtée la lui prend.
    const qui: Voiture[] = [];
    const d = this.devant(c, 0, this.sortie(c, bloc), qui);
    if (d === Infinity) return true;
    const o = qui[0];
    return (
      o !== undefined &&
      o.v > REGLAGES.voiture.roule &&
      o.arret < 0 &&
      d > c.tour.longueur + 4 &&
      this.voieLibre(o)
    );
  }

  /** Celle de devant a de quoi avancer encore: rien ne l'arrête avant deux longueurs. */
  private voieLibre(o: Voiture): boolean {
    const portee = 2 * o.tour.longueur + 2;
    const p = o.tour.arrets[(o.servi + 1) % Math.max(1, o.tour.arrets.length)];
    if (p !== undefined && avantDe(o.tour, o.s, p.a) < portee && Math.abs(p.retrait) <= 1.5)
      return false;
    return (
      o.cause === 'rien' &&
      this.devant(o, o.tour.longueur / 2, o.tour.longueur / 2 + portee, null) === Infinity
    );
  }

  /** Son prochain bloc a-t-il une zone ou un passage de celui-ci ? */
  private partage(o: Voiture, bloc: Bloc): boolean {
    const autre = this.prochain(o)?.bloc;
    return (
      autre !== undefined &&
      (autre.zones.some((z) => bloc.zones.some((y) => y.id === z.id)) ||
        autre.passages.some((p) => bloc.passages.some((q) => q.groupe === p.groupe)))
    );
  }

  /** Mètres d'ici au bout de sa sortie du bloc: sa longueur et deux mètres après lui. */
  private sortie(c: Voiture, bloc: Bloc): number {
    return avantDe(c.tour, c.s, bloc.a) + c.tour.longueur + 2;
  }

  private prochain(c: Voiture): { bloc: Bloc; d: number } | null {
    let mieux: { bloc: Bloc; d: number } | null = null;
    const nez = c.s + c.tour.longueur / 2;
    for (const bloc of c.tour.blocs) {
      if (bloc === c.tient) continue;
      const d = avantDe(c.tour, nez, bloc.de);
      if (d < (mieux?.d ?? Infinity)) mieux = { bloc, d };
    }
    return mieux;
  }

  private rendre(c: Voiture): void {
    const bloc = c.tient;
    if (bloc === null) return;
    const queue = c.s - c.tour.longueur / 2;
    const passe = (a: number): boolean => {
      const d = avantDe(c.tour, a, queue);
      return d > 0.3 && d < c.tour.tour / 2;
    };
    for (const p of bloc.passages) {
      const etat = this.passages[p.groupe];
      if (etat?.par !== c || !passe(p.a)) continue;
      etat.par = null;
      // Une autre attend: elle suit dans la même fermeture, tant que la foule n'a pas trop attendu.
      const { convoi, convoiLong } = REGLAGES.passage;
      const fermee = this.temps - etat.debut;
      if (
        (fermee < convoi && this.attendue(p.groupe, 0)) ||
        (fermee < convoiLong.fermee && this.attendue(p.groupe, convoiLong.attend))
      ) {
        etat.relais = this.temps + REGLAGES.passage.relais;
        continue;
      }
      this.ouvrir(etat);
    }
    for (const zone of bloc.zones)
      if (this.zones[zone.id] === c && passe(zone.a)) this.zones[zone.id] = null;
    if (passe(bloc.a)) c.tient = null;
  }

  /** Elle rentre: ce qu'elle avait réservé plus loin revient à tous. */
  private abandonner(c: Voiture): void {
    c.tient = null;
    this.zones.forEach((qui, i) => {
      if (qui === c) this.zones[i] = null;
    });
    for (const etat of this.passages)
      if (etat.par === c) {
        etat.par = null;
        this.ouvrir(etat);
      }
  }

  private fermer(etat: EtatPassage): void {
    etat.ferme = this.temps;
    etat.debut = this.temps;
  }

  private ouvrir(etat: EtatPassage): void {
    if (etat.ferme !== null) {
      const duree = this.temps - etat.debut;
      if (duree > this.fermeture.duree)
        this.fermeture = { duree, groupe: this.passages.indexOf(etat) };
    }
    etat.ferme = null;
    etat.relais = -1;
    etat.ouvert = this.temps;
  }

  /** Une voiture arrêtée depuis plus de `depuis` secondes attend-elle ce passage ? */
  private attendue(groupe: number, depuis: number): boolean {
    return this.voitures.some(
      (o) =>
        o.attend > 0 &&
        o.immobile >= depuis &&
        !o.barree &&
        o.tient === null &&
        this.prochain(o)?.bloc.passages.some((p) => p.groupe === groupe) === true,
    );
  }

  private delai(bloc: Bloc): number {
    let pire: number = REGLAGES.passage.prevenir;
    for (const p of bloc.passages) pire = Math.max(pire, this.passages[p.groupe]?.prevenir ?? 0);
    return pire;
  }

  /**
   * L'hôte décide de chaque coup. `groupe`: elle demande ce passage; `null`: un joueur l'arrête.
   * Au-delà du plafond, tout se tait: le cocher lève la main.
   */
  private sonner(c: Voiture, groupe: number | null): void {
    const { sonnette } = REGLAGES;
    const coup = { t: this.temps, x: c.x, y: c.y };
    this.demandees.push(coup);
    if (groupe !== null) {
      const etat = this.passages[groupe];
      if (etat === undefined || this.temps - etat.derniereSonnette < sonnette.lieu) return;
      if (this.temps - c.derniereSonnette < sonnette.voiture || !this.lieu.gens(groupe)) return;
    }
    let recents = 0;
    for (let i = this.sonnettes.length - 1; i >= 0; i--) {
      const o = this.sonnettes[i];
      if (o === undefined || this.temps - o.t > 60) break;
      // À portée d'une même oreille: deux fois la portée, d'un coup à l'autre.
      if (Math.hypot(o.x - c.x, o.y - c.y) < 2 * sonnette.portee) recents++;
    }
    if (recents >= sonnette.parMinute) return;
    if (groupe !== null) {
      const etat = this.passages[groupe];
      if (etat !== undefined) etat.derniereSonnette = this.temps;
    }
    c.derniereSonnette = this.temps;
    this.sonnettes.push(coup);
  }

  /** Son corps est-il sur un passage qu'elle tient ? */
  private surPassage(c: Voiture): boolean {
    const { longueur, tour } = c.tour;
    return (c.tient?.passages ?? []).some(
      (p) =>
        this.passages[p.groupe]?.par === c && avantDe(c.tour, c.s + longueur / 2, p.de) > tour / 2,
    );
  }

  private calmer(c: Voiture): void {
    c.patience = 0;
    c.pousse = false;
    c.seule = 0;
    c.suivi = 0;
  }

  /**
   * De proche en proche, un joueur occupé, resté sur la file, l'arrête en ce moment. On part de celles
   * qu'il arrête lui-même: deux voitures qui s'attendent ne se donnent pas raison l'une l'autre.
   */
  private tenuesParOccupe(): void {
    for (let change = this.voitures.some((c) => c.occupee); change;) {
      change = false;
      for (const c of this.voitures) {
        if (c.occupee || !(c.arret >= 0 ? this.retenueParOccupe(c) : this.parRicochet(c))) continue;
        c.occupee = true;
        change = true;
      }
    }
  }

  /** Son temps d'arrêt est fait: elle repartirait si celle qu'un joueur occupé arrête devant elle, ou devant sa place, bougeait. */
  private retenueParOccupe(c: Voiture): boolean {
    if (!c.retenue) return false;
    pointDe(c.tour, c.s, point);
    const { x, y } = point;
    return this.voitures.some(
      (o) =>
        o !== c &&
        o.occupee &&
        (Math.hypot(o.x - x, o.y - y) < c.tour.longueur + 5 ||
          (o.tour === c.tour && avantDe(c.tour, c.s, o.s) === this.ecartDevant(c))),
    );
  }

  private parRicochet(c: Voiture): boolean {
    if (c.immobile === 0) return false;
    if (c.cause === 'voiture') return c.derriere?.occupee === true;
    if (c.cause !== 'bloc') return false;
    const bloc = this.prochain(c)?.bloc;
    if (bloc === undefined) return false;
    // Celle qui tient son bloc, celle qui en bouche la sortie, ou celle dont c'est le tour avant elle.
    const sortie: Voiture[] = [];
    this.devant(c, 0, this.sortie(c, bloc), sortie);
    return (
      sortie[0]?.occupee === true ||
      bloc.zones.some((z) => this.zones[z.id]?.occupee === true) ||
      bloc.passages.some((q) => this.passages[q.groupe]?.par?.occupee === true) ||
      this.voitures.some((o) => o.occupee && o.attend > c.attend && this.partage(o, bloc))
    );
  }

  /** Rend l'allure la plus vive permise par un joueur devant, ou `null`: elle s'arrête pour lui. */
  private patienter(c: Voiture, joueur: Joueur | null, nez: number, genee: boolean): number | null {
    const { dt, patience: p } = REGLAGES;
    const repart = this.surPassage(c) ? p.surPassage : p.repart;
    const { allure } = c.tour;
    c.absent = joueur === null ? c.absent + dt : 0;
    c.suivi = joueur !== null && nez > 2 && c.v >= p.approche - 0.1 ? c.suivi + c.v * dt : 0;
    if (joueur === null) {
      c.seule += c.v * dt;
      // Il s'écarte un instant et revient: l'attente court toujours, mais il garde `preavis` devant lui.
      if (c.patience > 0 && c.v < 0.05)
        c.patience = Math.max(
          c.patience,
          Math.min(c.patience + dt, c.immobile > p.tour ? repart + p.annonce : repart - p.preavis),
        );
      // Arrêtée pour autre chose, elle finit par oublier un joueur parti depuis longtemps.
      if ((c.seule > p.oubli || c.absent > p.absent) && !(c.pousse && genee)) this.calmer(c);
      return allure;
    }
    c.seule = 0;
    if (joueur.occupe === true) return null;
    // Il marche devant elle, elle roule à son pas: elle n'est plus arrêtée par lui. S'il s'arrête, tout recommence.
    if (c.suivi > p.suit) this.calmer(c);
    if (c.pousse) return nez < 0.6 ? p.pas : nez < p.loin ? p.approche : allure;
    // Qui marche devant elle la retient aussi: au pas derrière lui, sa patience court comme à l'arrêt.
    if (c.v < 0.05 || (c.v < p.trotte * allure && nez < REGLAGES.voiture.personne + 1)) {
      const avant = c.patience;
      // Déjà arrêtée pour autre chose, elle a déjà attendu: il lui reste au moins `preavis`.
      if (avant === 0) c.patience = Math.max(0, Math.min(c.immobile, repart - p.preavis));
      // Celle d'avant a déjà patienté et sonné ici: il est prévenu, celle-ci lui laisse `memoireReste`.
      const { averti } = this;
      const prevenu =
        this.temps - averti.t < p.memoire &&
        Math.hypot(joueur.x - averti.x, joueur.y - averti.y) < p.memoireLoin;
      if (avant === 0 && prevenu) c.patience = Math.max(c.patience, repart - p.memoireReste);
      c.patience += dt;
      // Un coup à l'arrêt, un autre avant de repartir.
      const pret = repart + p.annonce;
      if (avant === 0 || avant >= pret || (avant < repart && c.patience >= repart))
        this.sonner(c, null);
      c.pousse = c.patience >= pret;
      if (c.pousse) this.averti = { x: joueur.x, y: joueur.y, t: this.temps };
    }
    return null;
  }

  /** `auPas`: l'heure du jeu va à son pas; `false`: une scène la fige, ou elle file. */
  pas(minute: number, joueurs: readonly Joueur[], auPas = true): void {
    const { dt, voiture: r, arret } = REGLAGES;
    this.temps += dt;
    if (auPas) this.horsPas = null;
    else this.horsPas ??= this.temps;
    const duJour = minute % 1440;
    for (const etat of this.passages)
      if (etat.par === null && etat.ferme !== null && etat.relais < this.temps) this.ouvrir(etat);
    for (const c of this.voitures) {
      const { tour } = c;
      const demi = tour.longueur / 2;
      const place = tour.repos[c.rang];
      const portee = r.ranger * tour.longueur;
      if (c.repos) {
        // Elle part quand son service l'appelle et que la file est libre derrière et devant elle.
        c.appelee = this.service(tour, c.rang, duJour) ? c.appelee + dt : 0;
        if (c.appelee === 0 || this.genee(c)) continue;
        c.repos = false;
        c.appelee = 0;
      }
      let limite = Infinity;
      let cause = 'rien' as Cause;
      /** Le prochain endroit où elle s'arrête d'elle-même: arrêt ou place de repos. */
      let halte = Infinity;
      const jusqua = (d: number, pourquoi: Cause): void => {
        if (d >= limite) return;
        limite = d;
        cause = pourquoi;
      };
      // Revenue sur sa file, elle oublie d'où elle sort.
      const [premier] = c.retraits;
      if (premier !== undefined) {
        const fait = avantDe(tour, premier.a, c.s);
        if (fait > portee && fait < tour.tour - portee) c.retraits.shift();
      }
      const seRanger = (la: Retrait, d: number): void => {
        if (la.retrait !== 0 && d <= portee && !c.retraits.includes(la)) c.retraits.push(la);
      };
      // Sa place de repos: elle y rentre si son service est fini.
      if (place !== undefined && c.arret < 0 && !this.service(tour, c.rang, duJour)) {
        const d = avantDe(tour, c.s, place.a);
        // Trop près pour braquer quand son service finit: elle refait un tour, elle ne s'arrête pas sur la file.
        const braque = place.retrait === 0 || d > portee || c.retraits.includes(place);
        if (braque && d < 0.15) {
          this.abandonner(c);
          c.repos = true;
          c.v = 0;
          c.immobile = 0;
          c.occupee = false;
          this.calmer(c);
          this.poser(c);
          continue;
        }
        if (braque && d < tour.tour / 2) {
          halte = d;
          seRanger(place, d);
        }
      }
      // Ses arrêts, dans l'ordre: elle repart quand celle de devant a repris sa distance.
      const suivant = (c.servi + 1) % Math.max(1, tour.arrets.length);
      const prochain = tour.arrets[c.arret >= 0 ? c.servi : suivant];
      if (c.arret >= 0) {
        c.arret += dt;
        const pause = prochain?.pause ?? 0;
        const pret =
          c.arret >= pause * arret.long ||
          (c.arret >= pause && (this.distance(c) || this.pressee(c))) ||
          (c.arret >= pause * arret.court && this.trop(c));
        // Rangée au bord, elle ne reprend la file que si personne n'y passe.
        if (pret && !this.retient(c, pause) && !(this.rangee(c) && this.genee(c))) c.arret = -1;
        c.retenue = c.arret >= pause;
        if (c.arret >= 0) {
          c.v = 0;
          c.immobile = 0;
          c.occupee = false;
          continue;
        }
      } else if (prochain !== undefined) {
        const d = avantDe(tour, c.s, prochain.a);
        // Arrêt en retrait déjà pris: elle passe, on ne s'y range pas à deux.
        const pris =
          Math.abs(prochain.retrait) > 1.5 &&
          !c.retraits.includes(prochain) &&
          this.voitures.some((o) => o !== c && o.retraits.includes(prochain));
        if (pris && d < portee + 4) c.servi = suivant;
        else if (d < 0.15 || d > tour.tour - 0.3) {
          c.servi = suivant;
          c.arret = 0;
          c.v = 0;
          this.calmer(c);
          continue;
        }
        if (!pris) {
          halte = Math.min(halte, d);
          if (d <= halte) seRanger(prochain, d);
        }
      }
      limite = halte;
      const qui: Voiture[] = [];
      const autre = this.devant(c, demi, demi + r.regard, qui) - demi - r.ecart;
      jusqua(autre, 'voiture');
      const bloc = this.prochain(c);
      const demande = bloc === null ? 0 : tour.allure * this.delai(bloc.bloc) + 2;
      const pres = bloc !== null && bloc.d < demande && !(halte < bloc.d);
      let { d: vu, joueur } = this.joueurSur(c, joueurs, demi - 0.5, demi + r.regard);
      // Un joueur plus loin, dans le bloc ou à sa sortie: elle attend dehors, le bloc reste à tous.
      const dedans =
        pres && c.tient === null
          ? this.joueurSur(c, joueurs, demi, this.sortie(c, bloc.bloc) + REGLAGES.passage.aval)
              .joueur
          : null;
      const barre = dedans !== null && !c.pousse;
      // Un joueur la barre: son tour passe, son rang lui reste. Qui a déjà longtemps attendu garde aussi
      // son tour: un joueur qui va et vient dans le carrefour le lui ferait perdre à chaque passage.
      c.barree = barre && (dedans.occupe === true || c.immobile < REGLAGES.patience.tour);
      if (barre) {
        jusqua(bloc?.d === undefined ? 0 : Math.max(0, bloc.d - 0.5), 'joueur');
        if (joueur === null || vu - demi > (bloc?.d ?? 0)) {
          joueur = dedans;
          vu = Infinity;
        }
      }
      const nez = vu - demi;
      // Dans le bloc qu'elle tient ou à sa sortie. Plus loin, il ne l'empêche pas de le libérer.
      const genee =
        c.tient !== null &&
        this.joueurSur(c, joueurs, demi, this.sortie(c, c.tient) + REGLAGES.passage.aval).joueur !==
          null;
      const permis = this.patienter(c, joueur, nez, genee);
      if (permis === null && vu < Infinity) jusqua(Math.max(0, nez - r.personne), 'joueur');
      let rendu = false;
      // Arrêtée par un joueur avant d'entrer: elle rend tout le bloc, une autre peut passer.
      if (
        permis === null &&
        genee &&
        c.immobile > 1 &&
        c.tient !== null &&
        avantDe(tour, c.s + demi, c.tient.de) < tour.tour / 2
      ) {
        jusqua(Math.max(0, avantDe(tour, c.s + demi, c.tient.de) - 0.5), 'joueur');
        this.abandonner(c);
        rendu = true;
      }
      if (c.tient !== null)
        for (const p of c.tient.passages) {
          const etat = this.passages[p.groupe];
          if (etat?.par !== c) continue;
          const d = avantDe(tour, c.s + demi, p.de);
          // Déjà dessus: le passage reste fermé, personne ne traverse une voiture.
          if (d > tour.tour / 2) continue;
          // Un joueur l'arrête avant le passage: il revient à la foule, elle le redemandera.
          if (permis === null && genee && c.immobile > 1) {
            if (etat.ferme !== null) this.ouvrir(etat);
            jusqua(Math.max(0, d - 0.5), 'joueur');
            continue;
          }
          if (this.horsPas !== null) {
            // L'heure ne va plus à son pas: elle n'entre que si la foule avait déjà fini.
            // Sinon elle le rend: personne n'attend toute une scène devant un passage vide.
            if (etat.ferme === null || this.horsPas - etat.ferme < etat.prevenir) {
              if (etat.ferme !== null) this.ouvrir(etat);
              jusqua(Math.max(0, d - 0.5), 'heure');
            }
            continue;
          }
          if (etat.ferme === null && d / tour.allure <= etat.prevenir) {
            this.fermer(etat);
            this.sonner(c, p.groupe);
          }
          if (etat.ferme === null || this.temps - etat.ferme < etat.prevenir) {
            // Elle arrive juste quand le délai finit: elle ralentit au lieu de piler.
            const reste = etat.prevenir - (etat.ferme === null ? 0 : this.temps - etat.ferme);
            if (d / tour.allure < reste - 0.4) jusqua(Math.max(0, d - 0.5), 'prevenir');
          }
        }
      if (bloc !== null) {
        // On ne demande rien d'un arrêt ou d'une place de repos encore devant, ni hors de l'heure.
        const demander = pres && !barre && this.horsPas === null;
        if (demander && c.tient === null && this.libre(c, bloc.bloc)) {
          c.tient = bloc.bloc;
          c.attend = 0;
          for (const zone of bloc.bloc.zones) this.zones[zone.id] = c;
          for (const p of bloc.bloc.passages) {
            const etat = this.passages[p.groupe];
            if (etat !== undefined) etat.par = c;
          }
        } else {
          // Seule la première de la file compte: celle de derrière ne demande encore rien.
          if (!barre || c.attend === 0)
            c.attend = demander && autre > bloc.d - 0.6 ? c.attend + dt : 0;
          jusqua(Math.max(0, bloc.d - 0.5), this.horsPas === null ? 'bloc' : 'heure');
        }
      }
      // Elle a rendu le bloc, pas son rang: sinon, à chaque passage du joueur, tous la doublent.
      if (rendu) c.attend = c.immobile;
      if (this.accroche(c)) jusqua(0, 'voiture');
      const max = Math.min(tour.allure, permis ?? tour.allure);
      const voulu = Math.min(max, Math.sqrt(2 * r.freine * Math.max(0, limite)));
      const avant = c.v;
      c.v =
        voulu < c.v
          ? Math.max(voulu, c.v - r.freine * 2 * dt)
          : Math.min(voulu, c.v + r.accelere * dt);
      if (limite <= 0.02) c.v = 0;
      // Un joueur en dialogue contre son flanc: en tournant, son arrière le balaierait.
      const flanc = c.v > 0 ? this.balaie(c, joueurs) : null;
      if (flanc !== null) {
        c.v = Math.max(0, avant - r.freine * 2 * dt);
        cause = 'joueur';
        joueur = flanc;
      }
      c.s = boucle(c.s + Math.min(c.v * dt, Math.max(0, limite)), tour.tour);
      c.cause = cause;
      c.derriere = c.cause === 'voiture' ? (qui[0] ?? null) : null;
      c.immobile = c.v < 0.05 ? c.immobile + dt : 0;
      c.occupee = c.immobile > 0 && c.cause === 'joueur' && joueur?.occupe === true;
      this.poser(c);
      // Le corps repousse qui le touche, patience ou non: on glisse le long, jamais dedans.
      if (c.v > 0) for (const j of joueurs) this.ecarter(c, j);
      // Il n'a pas encore pu sortir: elle s'arrête, sauf si elle a déjà patienté.
      if (!c.pousse && c.v > 0 && this.dedans(c, joueurs)) {
        // Elle freine, elle ne se fige pas: lancée, elle le touche encore, et le relevé doit le voir.
        c.v = Math.max(0, avant - r.freine * 2 * dt);
        c.cause = 'joueur';
        c.pousse = c.immobile > REGLAGES.patience.repart + REGLAGES.patience.annonce;
      }
      this.rendre(c);
    }
    this.tenuesParOccupe();
  }

  /** Une voiture passe-t-elle devant sa place ? */
  private genee(c: Voiture): boolean {
    pointDe(c.tour, c.s, point);
    const { x, y } = point;
    for (const o of this.voitures)
      if (o !== c && !o.repos && Math.hypot(o.x - x, o.y - y) < c.tour.longueur + 5) return true;
    // Sa place est dans un bloc: elle attend qu'il soit à personne.
    for (const bloc of c.tour.blocs) {
      const dedans =
        avantDe(c.tour, bloc.de - c.tour.longueur, c.s) < bloc.a - bloc.de + 2 * c.tour.longueur;
      if (!dedans) continue;
      if (bloc.zones.some((z) => (this.zones[z.id] ?? null) !== null)) return true;
      if (bloc.passages.some((p) => (this.passages[p.groupe]?.par ?? null) !== null)) return true;
    }
    return false;
  }

  private ecartDevant(c: Voiture): number {
    let mieux = c.tour.tour;
    for (const o of this.voitures)
      if (o !== c && o.tour === c.tour && !o.repos)
        mieux = Math.min(mieux, avantDe(c.tour, c.s, o.s));
    return mieux;
  }

  private juste(c: Voiture): number {
    const n = this.voitures.filter((o) => o.tour === c.tour && !o.repos).length;
    return c.tour.tour / Math.max(1, n);
  }

  /** Celle de devant a repris sa distance. */
  private distance(c: Voiture): boolean {
    return this.ecartDevant(c) >= this.juste(c) * REGLAGES.arret.ecart;
  }

  /**
   * Au carrefour, deux voitures attendent déjà: elle reste à son arrêt, un temps, plutôt que d'allonger la
   * file. Sauf si on la suit sur la file: elle ferait attendre à son tour.
   */
  private retient(c: Voiture, pause: number): boolean {
    const { long, afflux } = REGLAGES.arret;
    if (c.arret >= pause * long + afflux.reste) return false;
    const suivie =
      Math.abs(this.ecartFile(c, c.s)) <= 1.5 &&
      this.voitures.some(
        (o) =>
          o !== c &&
          !o.repos &&
          o.arret < 0 &&
          avantDe(c.tour, o.s, c.s) < 25 &&
          (o.tour === c.tour || Math.hypot(o.x - c.x, o.y - c.y) < 12),
      );
    if (suivie) return false;
    const attendent = this.voitures.filter(
      (o) =>
        o !== c &&
        o.arret < 0 &&
        !o.repos &&
        o.immobile > 0 &&
        Math.hypot(o.x - afflux.x, o.y - afflux.y) < afflux.rayon,
    );
    return attendent.length >= afflux.voitures;
  }

  /** Une autre attend derrière elle, sur la file: elle ne s'attarde pas pour reprendre ses distances. */
  private pressee(c: Voiture): boolean {
    return this.voitures.some((o) => o.derriere === c && o.immobile > REGLAGES.arret.presse);
  }

  /** Celle de devant est déjà loin: on abrège. */
  private trop(c: Voiture): boolean {
    return this.ecartDevant(c) >= this.juste(c) * 1.3;
  }

  /** Elle pousse doucement un joueur vers le côté libre; aucun: il glisse le long d'elle. */
  private ecarter(c: Voiture, j: Joueur): void {
    const { corps, dt, patience } = REGLAGES;
    const libre = ecartCorps(c, j.x, j.y, corps.joueur);
    if (j.occupe === true || libre > (c.pousse ? 0.15 : 0.05)) return;
    // Le long de sa caisse ou derrière elle: en tournant, son arrière balaie. Il s'écarte d'autant,
    // par le plus court chemin libre.
    const long = (j.x - c.x) * c.ux + (j.y - c.y) * c.uy;
    if (long < c.tour.longueur / 2 - 1)
      for (let pas = 0.05; pas <= 0.3; pas += 0.05)
        for (const [a, b] of [
          [0, 1],
          [0, -1],
          [-0.7, 0.7],
          [-0.7, -0.7],
          [-1, 0],
        ] as const) {
          const x = j.x + (c.ux * a - c.uy * b) * pas;
          const y = j.y + (c.uy * a + c.ux * b) * pas;
          if (ecartCorps(c, x, y, corps.joueur) < 0 || this.lieu.bouche(x, y)) continue;
          j.x = x;
          j.y = y;
          return;
        }
    // Déjà dans le flanc: il en ressort vers la place libre la plus proche, toujours la même. D'un côté puis
    // de l'autre, entre un meuble et la caisse, il y restait.
    const pas = Math.max(patience.pousse * dt, Math.min(0.1 - libre, 0.15));
    for (let r = 0.1; r <= 2; r += 0.1)
      for (let a = 0; a < 16; a++) {
        const vx = Math.cos((a * Math.PI) / 8);
        const vy = Math.sin((a * Math.PI) / 8);
        const x = j.x + vx * r;
        const y = j.y + vy * r;
        if (ecartCorps(c, x, y, corps.joueur) < 0.1 || this.lieu.bouche(x, y)) continue;
        // Jamais devant elle: elle le pousserait jusqu'au bout de la rue.
        const devant = (x - c.x) * c.ux + (y - c.y) * c.uy > c.tour.longueur / 2;
        const travers = Math.abs((y - c.y) * c.ux - (x - c.x) * c.uy);
        if (devant && travers < c.tour.largeur / 2 + corps.joueur + 0.1) continue;
        const d = Math.min(pas, r);
        j.x += vx * d;
        j.y += vy * d;
        return;
      }
    this.coince += dt;
  }
}
