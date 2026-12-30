/** Les joueurs du simulateur: comment deux personnes gênent les voitures, au pire. */
import type { Tour } from './plan.ts';
import { REGLAGES } from './reglages.ts';
import { ecartCorps, type Joueur, type Voiture } from './voitures.ts';

export const SORTES = [
  'aucun',
  'plantes',
  'relais',
  'marchent',
  'parlent',
  'occupes',
  'dedans',
] as const;
/**
 * `plantes`: chacun se plante sur une file, 1 à 2 min, puis ailleurs. `relais`: au même endroit, l'un
 * remplace l'autre toutes les 15 s, 4 min durant. `marchent`: ils longent les files et les coupent en
 * courant. `parlent`: chacun ouvre un dialogue sur une file; il est d'abord posé au bord.
 * `occupes`: comme `plantes`, mais en dialogue et restés sur la file, au pire cas: rien ne les touche.
 * `dedans`: posés de force dans une voiture qui roule. Aucun jeu ne le fait: cela prouve que le relevé voit un contact.
 */
export type Sorte = (typeof SORTES)[number];

const MARCHE = 1.5;
const COURSE = 3.2;

export class Joueurs {
  readonly liste: Joueur[] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  private readonly jusque = [0, 0];
  private readonly rangs = [0, 0];
  private readonly buts = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  private readonly files = [0, 0];
  private graine: number;
  /** Le bord de l'endroit gardé: un long calcul, fait une fois. */
  private bord: { x: number; y: number; libre: { x: number; y: number } } | null = null;

  constructor(
    private readonly sorte: Exclude<Sorte, 'aucun'>,
    private readonly tours: readonly Tour[],
    graine: number,
    private readonly bouche: (x: number, y: number) => boolean,
  ) {
    this.graine = graine * 7919;
    if (sorte === 'occupes') for (const j of this.liste) j.occupe = true;
  }

  private hasard(): number {
    this.graine = (Math.imul(this.graine, 1103515245) + 12345) >>> 0;
    return (this.graine >>> 8) / 0x1000000;
  }

  /** Un point d'une file, à plus de 8 m de toute voiture: on ne naît pas sous un cheval. */
  private endroit(k: number, voitures: readonly Voiture[]): void {
    for (let essai = 0; essai < 40; essai++) {
      const t = Math.floor(this.hasard() * 3);
      const tour = this.tours[t];
      if (tour === undefined) return;
      const i = Math.floor(this.hasard() * tour.x.length);
      const x = tour.x[i] ?? 0;
      const y = tour.y[i] ?? 0;
      if (voitures.some((o) => Math.hypot(o.x - x, o.y - y) < 8)) continue;
      this.files[k] = t;
      this.rangs[k] = i;
      Object.assign(this.buts[k] ?? {}, { x, y });
      return;
    }
  }

  /** Le point le plus proche hors du chemin de toute voiture: où le jeu pose qui ouvre un dialogue. */
  private auBord(x: number, y: number): { x: number; y: number } {
    for (let r = 0.25; r < 8; r += 0.25)
      for (let a = 0; a < 16; a++) {
        const px = x + r * Math.cos((a * Math.PI) / 8);
        const py = y + r * Math.sin((a * Math.PI) / 8);
        if (this.bouche(px, py)) continue;
        const gene = this.tours.some((t) => {
          const d = t.largeur / 2 + 0.7;
          return t.x.some((tx, i) => Math.hypot(tx - px, (t.y[i] ?? 0) - py) < d);
        });
        if (!gene) return { x: px, y: py };
      }
    return { x, y };
  }

  bouge(t: number, voitures: readonly Voiture[]): void {
    const { dt } = REGLAGES;
    if (this.sorte === 'dedans') {
      const roulent = voitures.filter((o) => o.v > 0.5);
      this.liste.forEach((j, k) => {
        const o = roulent[k];
        if (o !== undefined) Object.assign(j, { x: o.x, y: o.y });
      });
      return;
    }
    this.liste.forEach((j, k) => {
      const but = this.buts[k];
      if (but === undefined) return;
      if (t >= (this.jusque[k] ?? 0)) this.change(j, k, but, t, voitures);
      if (this.sorte === 'marchent') this.marche(k, but);
      // Il rejoint sa place à pied, sans entrer dans une voiture.
      const d = Math.hypot(but.x - j.x, but.y - j.y);
      if (d < 0.05) return;
      if (this.sorte === 'plantes' || this.sorte === 'occupes') return;
      const pas = Math.min(d, (this.sorte === 'marchent' && k === 1 ? COURSE : MARCHE) * dt);
      const x = j.x + ((but.x - j.x) / d) * pas;
      const y = j.y + ((but.y - j.y) / d) * pas;
      const { joueur } = REGLAGES.corps;
      const touche = voitures.some((o) => {
        if (Math.hypot(o.x - x, o.y - y) > 4) return false;
        const apres = ecartCorps(o, x, y, joueur);
        return apres < 0 && apres < ecartCorps(o, j.x, j.y, joueur);
      });
      if (touche) return;
      j.x = x;
      j.y = y;
    });
  }

  private change(
    j: Joueur,
    k: number,
    but: { x: number; y: number },
    t: number,
    voitures: readonly Voiture[],
  ): void {
    if (this.sorte === 'relais') {
      // Le premier garde l'endroit 4 min; ils y sont tour à tour, l'autre attend à côté.
      if (k === 1) return;
      this.jusque[0] = t + 240;
      this.jusque[1] = Infinity;
      this.endroit(0, voitures);
      const autre = this.buts[1];
      if (autre !== undefined) Object.assign(autre, but);
      for (const q of this.liste) Object.assign(q, but);
      return;
    }
    this.jusque[k] = t + 60 + this.hasard() * 60;
    this.endroit(k, voitures);
    j.x = but.x;
    j.y = but.y;
    if (this.sorte === 'parlent') Object.assign(but, this.auBord(but.x, but.y));
  }

  /** Le relais: l'un sur la file, l'autre à 3 m, et l'inverse toutes les 15 s. */
  relaie(t: number): void {
    if (this.sorte !== 'relais') return;
    const tour = this.tours[this.files[0] ?? 0];
    if (tour === undefined) return;
    const i = this.rangs[0] ?? 0;
    const x = tour.x[i] ?? 0;
    const y = tour.y[i] ?? 0;
    if (this.bord?.x !== x || this.bord.y !== y) this.bord = { x, y, libre: this.auBord(x, y) };
    const bord = this.bord.libre;
    const premier = Math.floor(t / 15) % 2;
    Object.assign(this.buts[premier] ?? {}, { x, y });
    Object.assign(this.buts[1 - premier] ?? {}, bord);
  }

  /** L'un longe la file à pied, devant les voitures; l'autre la coupe et la recoupe en courant. */
  private marche(k: number, but: { x: number; y: number }): void {
    const tour = this.tours[this.files[k] ?? 0];
    const j = this.liste[k];
    if (tour === undefined || j === undefined) return;
    if (Math.hypot(but.x - j.x, but.y - j.y) > 0.3) return;
    const n = tour.x.length;
    const i = this.rangs[k] ?? 0;
    if (k === 0) {
      const suivant = (i + 4) % n;
      this.rangs[k] = suivant;
      Object.assign(but, { x: tour.x[suivant] ?? 0, y: tour.y[suivant] ?? 0 });
      return;
    }
    const x = tour.x[i] ?? 0;
    const y = tour.y[i] ?? 0;
    const ax = tour.x[(i + 1) % n] ?? 0;
    const ay = tour.y[(i + 1) % n] ?? 0;
    const l = Math.hypot(ax - x, ay - y) || 1;
    const cote = -(j.x - x) * (ay - y) + (j.y - y) * (ax - x) > 0 ? -2.5 : 2.5;
    const px = x - ((ay - y) / l) * cote;
    const py = y + ((ax - x) / l) * cote;
    if (!this.bouche(px, py)) Object.assign(but, { x: px, y: py });
  }
}
