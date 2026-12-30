/**
 * Les passants tels que l'écran les montrerait: leur place de l'heure (la vraie foule du jeu),
 * retenue au bord d'un passage fermé puis rattrapée, comme devant un tram
 * (`src/rendu/tramway/passants.ts`). La simulation des voitures ne les lit jamais.
 */
import { REGLAGES } from './reglages.ts';

export interface PlaceVraie {
  id: number;
  x: number;
  y: number;
  speed: number;
  moving?: number;
}

interface Suivi {
  /** Ses places vraies, une par relevé: x, y à la suite. */
  readonly pas: number[];
  /** Retard, en relevés. */
  retard: number;
  vitesse: number;
  x: number;
  y: number;
  retenu: boolean;
  attente: number;
  vu: boolean;
  sorti: boolean;
}

/** Le groupe de passage dont la bande contient ce point, -1: aucun. */
export type Bande = (x: number, y: number) => number;

export class Passants {
  readonly suivis = new Map<number, Suivi>();
  /** Retenus en ce moment, par groupe. */
  readonly retenus = new Map<number, Suivi[]>();
  plusLongRetard = 0;

  constructor(private readonly bande: Bande) {}

  /** `fige`: l'heure ne court plus; comme dans le jeu, ce temps n'entre pas dans le retard. */
  releve(
    vrais: readonly PlaceVraie[],
    combien: number,
    ferme: (groupe: number) => boolean,
    fige = false,
  ): void {
    const dt = REGLAGES.dt * REGLAGES.foulePas;
    const r = REGLAGES.passant;
    for (const s of this.suivis.values()) s.vu = false;
    for (let i = 0; i < combien; i++) {
      const w = vrais[i];
      if (w === undefined) continue;
      let s = this.suivis.get(w.id);
      if (s === undefined) {
        s = {
          ...{ pas: [w.x, w.y], retard: 0, vitesse: w.speed, x: w.x, y: w.y },
          ...{ retenu: false, attente: 0, vu: true, sorti: false },
        };
        this.suivis.set(w.id, s);
        continue;
      }
      s.vu = true;
      s.vitesse = w.speed;
      if (!fige) s.pas.push(w.x, w.y);
    }
    this.retenus.clear();
    // Ceux qui attendent déjà font la file: on les regarde du plus ancien au plus récent.
    const ordre = [...this.suivis].sort(([, a], [, b]) => b.attente - a.attente);
    const debout: Suivi[] = [];
    for (const [id, s] of ordre) {
      if (!s.vu) s.sorti = true;
      const dernier = s.pas.length / 2 - 1;
      const ici = s.sorti ? dernier - s.retard : dernier - s.retard - (s.vu && !fige ? 1 : 0);
      // Un relevé de plus, et un peu de rattrapage.
      const gagne = s.retard > 0 ? (r.rattrape / Math.max(0.5, s.vitesse)) * 1 : 0;
      const voulu = Math.min(dernier, Math.max(0, ici) + 1 + gagne);
      const [x, y] = this.a(s, voulu);
      const depuis = this.bande(s.x, s.y);
      const vers = this.bande(x, y);
      let groupe = -1;
      if (vers >= 0 && depuis !== vers && ferme(vers)) groupe = vers;
      else if (depuis < 0) {
        const l = Math.hypot(x - s.x, y - s.y);
        if (l > 1e-3)
          for (const o of debout) {
            const dx = o.x - s.x;
            const dy = o.y - s.y;
            const devant = (dx * (x - s.x) + dy * (y - s.y)) / l;
            const cote = Math.abs(dx * (y - s.y) - dy * (x - s.x)) / l;
            if (devant > 0 && devant < r.devant && cote < r.travers) groupe = this.groupeDe(o);
          }
      }
      // Jamais lâché devant un passage fermé, si en retard soit-il: il irait sous la voiture.
      if (groupe >= 0) {
        s.retenu = true;
        s.attente += dt;
        s.retard = Math.min(dernier, dernier - Math.max(0, ici));
        debout.push(s);
        this.retenus.set(groupe, [...(this.retenus.get(groupe) ?? []), s]);
      } else {
        s.retenu = false;
        s.attente = 0;
        s.x = x;
        s.y = y;
        s.retard = Math.max(0, dernier - voulu);
        if (s.sorti && s.retard <= 0.01) {
          this.suivis.delete(id);
          continue;
        }
      }
      this.plusLongRetard = Math.max(this.plusLongRetard, s.retard * s.vitesse * dt);
      // On oublie les pas déjà faits.
      const inutiles = Math.floor(dernier - s.retard) - 2;
      if (inutiles > 40) s.pas.splice(0, inutiles * 2);
    }
  }

  private groupeDe(o: Suivi): number {
    for (const [groupe, liste] of this.retenus) if (liste.includes(o)) return groupe;
    return -1;
  }

  private a(s: Suivi, k: number): [number, number] {
    const i = Math.min(s.pas.length / 2 - 1, Math.max(0, Math.floor(k)));
    const j = Math.min(s.pas.length / 2 - 1, i + 1);
    const f = Math.min(1, Math.max(0, k - i));
    const n = (q: number): number => s.pas[q] ?? 0;
    return [n(2 * i) * (1 - f) + n(2 * j) * f, n(2 * i + 1) * (1 - f) + n(2 * j + 1) * f];
  }
}
