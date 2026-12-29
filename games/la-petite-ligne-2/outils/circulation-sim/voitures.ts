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
  /** En dialogue, geste ou scène: on ne l'écarte pas. */
  occupe: boolean;
}

export interface Voiture {
  readonly tour: Tour;
  readonly rang: number;
  readonly numero: number;
  s: number;
  v: number;
  /** Au repos à sa place, hors de la file. */
  repos: boolean;
  /** Arrêt servi le plus récent, et depuis quand elle y est (s), -1: elle roule. */
  servi: number;
  arret: number;
  /** Bloc tenu, et celui qu'elle attend depuis `attend` secondes. */
  tient: Bloc | null;
  attend: number;
  /** Temps immobile hors arrêt et repos (s), et devant qui. */
  immobile: number;
  cause: Cause;
  patience: number;
  derniereSonnette: number;
  x: number;
  y: number;
  ux: number;
  uy: number;
}
export type Cause = 'rien' | 'voiture' | 'joueur' | 'bloc' | 'prevenir';

/** Un passage vu par les piétons. */
export interface EtatPassage {
  par: Voiture | null;
  /** Fermé depuis (s de simulation), `null`: ouvert. */
  ferme: number | null;
  ouvert: number;
  /** Début de la fermeture en cours, relais compris, et jusqu'à quand on l'offre à la suivante. */
  debut: number;
  relais: number;
}

const avantDe = (t: Tour, de: number, a: number): number => boucle(a - de, t.tour);
const point = { x: 0, y: 0 };

export class Circulation {
  readonly voitures: Voiture[] = [];
  readonly passages: EtatPassage[];
  readonly zones: (Voiture | null)[];
  /** Appelé quand une voiture ferme un passage ou s'arrête devant quelqu'un. */
  sonne: (voiture: Voiture, groupe: number) => void = () => undefined;
  temps = 0;

  constructor(tours: readonly Tour[], groupes: number, zones: number) {
    this.passages = Array.from({ length: groupes }, () => ({
      par: null,
      ferme: null,
      ouvert: -99,
      debut: 0,
      relais: -1,
    }));
    this.zones = Array.from({ length: zones }, () => null);
    for (const tour of tours)
      for (let rang = 0; rang < tour.voitures; rang++) {
        const voiture: Voiture = {
          ...{ tour, rang, numero: this.voitures.length, v: 0, servi: -1, arret: -1, tient: null },
          s: tour.repos[rang]?.a ?? 0,
          repos: true,
          ...{ attend: 0, immobile: 0, cause: 'rien', patience: 0, derniereSonnette: -99 },
          ...{ x: 0, y: 0, ux: 0, uy: 1 },
        };
        this.poser(voiture);
        this.voitures.push(voiture);
      }
  }

  service(tour: Tour, rang: number, minute: number): boolean {
    let combien = 0;
    for (const [de, n] of tour.heures) if (minute >= de) combien = n;
    return combien > rang;
  }

  private poser(c: Voiture): void {
    const { tour } = c;
    pointDe(tour, c.s + 0.5, point);
    const { x: ax, y: ay } = point;
    pointDe(tour, c.s - 0.5, point);
    const l = Math.hypot(ax - point.x, ay - point.y) || 1;
    c.ux = (ax - point.x) / l;
    c.uy = (ay - point.y) / l;
    pointDe(tour, c.s, point);
    // Hors service, elle est rangée au bord: `retrait` mètres à droite de la file.
    const retrait = c.repos ? (tour.repos[c.rang]?.retrait ?? 0) : this.retrait(c);
    c.x = point.x - c.uy * retrait;
    c.y = point.y + c.ux * retrait;
  }

  private retrait(c: Voiture): number {
    const arret = c.tour.arrets[c.servi];
    if (c.arret < 0 || arret === undefined) return 0;
    return arret.retrait;
  }

  /** Mètres libres sur sa file jusqu'à la première voiture, `Infinity`: personne. */
  private devant(c: Voiture, depuis: number, jusque: number, qui: Voiture[] | null): number {
    const { tour } = c;
    const { travers } = REGLAGES.voiture;
    let mieux = Infinity;
    for (const o of this.voitures) {
      if (o === c || o.repos) continue;
      if (Math.abs(o.x - c.x) > jusque + 14 || Math.abs(o.y - c.y) > jusque + 14) continue;
      if (o.arret >= 0 && Math.abs(this.retrait(o)) > 1.5) continue;
      const demi = o.tour.longueur / 2 - 0.4;
      for (let d = depuis; d <= jusque && d < mieux; d += 0.5) {
        pointDe(tour, c.s + d, point);
        let touche = false;
        for (const k of [-1, -0.33, 0.33, 1]) {
          const dx = o.x + o.ux * demi * k - point.x;
          const dy = o.y + o.uy * demi * k - point.y;
          if (dx * dx + dy * dy < travers * travers) touche = true;
        }
        if (!touche) continue;
        mieux = d;
        if (qui !== null) qui[0] = o;
        break;
      }
    }
    return mieux;
  }

  private joueurDevant(
    c: Voiture,
    joueurs: readonly Joueur[],
  ): { d: number; joueur: Joueur | null } {
    let d = Infinity;
    let qui: Joueur | null = null;
    const demi = c.tour.longueur / 2;
    for (const j of joueurs) {
      if (Math.hypot(j.x - c.x, j.y - c.y) > REGLAGES.voiture.regard + demi) continue;
      for (let s = demi - 0.5; s < REGLAGES.voiture.regard; s += 0.5) {
        pointDe(c.tour, c.s + s, point);
        if (Math.hypot(j.x - point.x, j.y - point.y) > c.tour.largeur / 2 + 0.35) continue;
        if (s - demi < d) {
          d = s - demi;
          qui = j;
        }
        break;
      }
    }
    return { d, joueur: qui };
  }

  private libre(c: Voiture, bloc: Bloc): boolean {
    for (const zone of bloc.zones) if ((this.zones[zone.id] ?? null) !== null) return false;
    for (const p of bloc.passages) {
      const etat = this.passages[p.groupe];
      if (etat?.par !== null) return false;
      if (etat.relais < this.temps && this.temps - etat.ouvert < REGLAGES.passage.pietons)
        return false;
    }
    // Premier arrivé, premier servi: personne n'attend depuis plus longtemps la même chose.
    for (const o of this.voitures) {
      if (o === c || o.attend <= c.attend || o.tient !== null) continue;
      const autre = this.prochain(o);
      if (autre === null) continue;
      const commun =
        autre.bloc.zones.some((z) => bloc.zones.some((y) => y.id === z.id)) ||
        autre.bloc.passages.some((p) => bloc.passages.some((q) => q.groupe === p.groupe));
      if (commun) return false;
    }
    // La sortie: sa longueur et deux mètres, sans personne.
    const fin = avantDe(c.tour, c.s, bloc.a) + c.tour.longueur / 2;
    return this.devant(c, 0, fin + c.tour.longueur / 2 + 2, null) === Infinity;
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
      if (this.temps - etat.debut < REGLAGES.passage.convoi && this.attendue(p.groupe)) {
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

  private ouvrir(etat: EtatPassage): void {
    etat.ferme = null;
    etat.relais = -1;
    etat.ouvert = this.temps;
  }

  private attendue(groupe: number): boolean {
    return this.voitures.some(
      (o) =>
        o.attend > 0 &&
        o.tient === null &&
        this.prochain(o)?.bloc.passages.some((p) => p.groupe === groupe) === true,
    );
  }

  pas(minute: number, joueurs: readonly Joueur[]): void {
    const { dt, voiture: r, passage, arret, patience } = REGLAGES;
    this.temps += dt;
    for (const etat of this.passages)
      if (etat.par === null && etat.ferme !== null && etat.relais < this.temps) this.ouvrir(etat);
    for (const c of this.voitures) {
      const { tour } = c;
      const demi = tour.longueur / 2;
      const place = tour.repos[c.rang];
      if (c.repos) {
        // Elle part quand son service l'appelle et que la file est libre derrière et devant elle.
        if (!this.service(tour, c.rang, minute) || this.genee(c)) continue;
        c.repos = false;
        this.poser(c);
        continue;
      }
      let limite = Infinity;
      let cause: Cause = 'rien';
      /** Le prochain endroit où elle s'arrête d'elle-même: arrêt ou place de repos. */
      let halte = Infinity;
      const jusqua = (d: number, pourquoi: Cause): void => {
        if (d >= limite) return;
        limite = d;
        cause = pourquoi;
      };
      // Sa place de repos: elle y rentre si son service est fini.
      if (place !== undefined && !this.service(tour, c.rang, minute)) {
        const d = avantDe(tour, c.s, place.a);
        if (d < 0.15) {
          this.abandonner(c);
          c.repos = true;
          c.v = 0;
          c.arret = -1;
          this.poser(c);
          continue;
        }
        if (d < tour.tour / 2) halte = d;
      }
      // Ses arrêts, dans l'ordre: elle repart quand celle de devant a repris sa distance.
      const suivant = (c.servi + 1) % Math.max(1, tour.arrets.length);
      const prochain = tour.arrets[c.arret >= 0 ? c.servi : suivant];
      if (c.arret >= 0) {
        c.arret += dt;
        const pause = prochain?.pause ?? 0;
        const pret =
          c.arret >= pause * arret.long ||
          (c.arret >= pause && this.distance(c)) ||
          (c.arret >= pause * arret.court && this.trop(c));
        // Rangée au bord, elle ne reprend la file que si personne n'y passe.
        if (pret && !(Math.abs(this.retrait(c)) > 1.5 && this.genee(c))) c.arret = -1;
        if (c.arret >= 0) {
          c.v = 0;
          c.immobile = 0;
          this.poser(c);
          continue;
        }
      } else if (prochain !== undefined) {
        const d = avantDe(tour, c.s, prochain.a);
        // Arrêt en retrait déjà pris: elle passe, on ne s'y range pas à deux.
        const pris =
          Math.abs(prochain.retrait) > 1.5 &&
          this.voitures.some(
            (o) => o !== c && o.tour === tour && o.arret >= 0 && o.servi === suivant,
          );
        if (pris && d < 12) c.servi = suivant;
        else if (d < 0.15 || d > tour.tour - 0.3) {
          c.servi = suivant;
          c.arret = 0;
          c.v = 0;
          continue;
        }
        if (!pris) halte = Math.min(halte, d);
      }
      limite = halte;
      const autre = this.devant(c, demi, demi + r.regard, null) - demi - r.ecart;
      jusqua(autre, 'voiture');
      const { d: loin, joueur } = this.joueurDevant(c, joueurs);
      let pousse = false;
      let auPas = false;
      if (joueur !== null) {
        if (c.patience >= patience.repart && !joueur.occupe) pousse = true;
        else jusqua(loin - r.personne, 'joueur');
        if (c.v < 0.05) c.patience += dt;
        if (c.patience > 0 && c.patience <= dt) this.sonne(c, -1);
      } else if (c.patience > 0) c.patience = Math.max(0, c.patience - dt / 4);
      // Le bloc qu'elle tient: elle attend devant un passage que la foule ait fini.
      if (c.tient !== null)
        for (const p of c.tient.passages) {
          const etat = this.passages[p.groupe];
          if (etat?.par !== c) continue;
          const d = avantDe(tour, c.s + demi, p.de);
          // Un joueur la tient arrêtée: la foule n'attend pas avec elle, le passage lui revient.
          if (joueur !== null && !pousse && c.immobile > 1) {
            if (etat.ferme !== null) this.ouvrir(etat);
            if (d <= tour.tour / 2) jusqua(Math.max(0, d - 0.5), 'joueur');
            continue;
          }
          if (d > tour.tour / 2) {
            // Déjà dessus, passage rendu à la foule: elle le redemande et finit au pas.
            if (etat.ferme === null) {
              etat.ferme = this.temps;
              etat.debut = this.temps;
            }
            if (this.temps - etat.ferme < passage.prevenir && etat.ferme === etat.debut)
              auPas ||= c.v <= patience.pas;
            continue;
          }
          if (etat.ferme === null && d / tour.allure <= passage.prevenir) {
            etat.ferme = this.temps;
            etat.debut = this.temps;
            this.sonne(c, p.groupe);
          }
          if (etat.ferme === null || this.temps - etat.ferme < passage.prevenir) {
            // Elle arrive juste quand le délai finit: elle ralentit au lieu de piler.
            const reste = passage.prevenir - (etat.ferme === null ? 0 : this.temps - etat.ferme);
            if (d / tour.allure < reste - 0.4) jusqua(Math.max(0, d - 0.5), 'prevenir');
          }
        }
      const bloc = this.prochain(c);
      if (bloc !== null) {
        const pres = bloc.d < tour.allure * passage.prevenir + 2;
        // On ne demande rien d'un arrêt ou d'une place de repos encore devant.
        const avant = halte < bloc.d;
        if (pres && !avant && c.tient === null && this.libre(c, bloc.bloc)) {
          c.tient = bloc.bloc;
          c.attend = 0;
          for (const zone of bloc.bloc.zones) this.zones[zone.id] = c;
          for (const p of bloc.bloc.passages) {
            const etat = this.passages[p.groupe];
            if (etat !== undefined) etat.par = c;
          }
        } else {
          // Seule la première de la file compte: celle de derrière ne demande encore rien.
          c.attend = pres && !avant && autre > bloc.d - 0.6 ? c.attend + dt : 0;
          jusqua(bloc.d - 0.5, 'bloc');
        }
      }
      const max = pousse || auPas ? patience.pas : tour.allure;
      const voulu = Math.min(max, Math.sqrt(2 * r.freine * Math.max(0, limite)));
      c.v =
        voulu < c.v
          ? Math.max(voulu, c.v - r.freine * 2 * dt)
          : Math.min(voulu, c.v + r.accelere * dt);
      if (limite <= 0.02) c.v = 0;
      c.s = boucle(c.s + Math.min(c.v * dt, Math.max(0, limite)), tour.tour);
      c.cause = cause;
      c.immobile = c.v < 0.05 ? c.immobile + dt : 0;
      this.poser(c);
      if (pousse && joueur !== null) this.ecarter(c, joueur);
      this.rendre(c);
    }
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

  /** Celle de devant est déjà loin: on abrège. */
  private trop(c: Voiture): boolean {
    return this.ecartDevant(c) >= this.juste(c) * 1.3;
  }

  private ecarter(c: Voiture, j: Joueur): void {
    const dx = j.x - c.x;
    const dy = j.y - c.y;
    const long = dx * c.ux + dy * c.uy;
    const cote = -dx * c.uy + dy * c.ux;
    const libre = c.tour.largeur / 2 + 0.4;
    if (Math.abs(long) > c.tour.longueur / 2 + 0.6 || Math.abs(cote) >= libre) return;
    const sens = cote >= 0 ? 1 : -1;
    const pas = 0.5 * REGLAGES.dt;
    j.x += -c.uy * sens * pas;
    j.y += c.ux * sens * pas;
  }
}
