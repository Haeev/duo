/**
 * Rives arrondies d'un grand lieu (rendu encré): la ligne d'eau ne suit plus les marches que la
 * grille dessine le long d'une rivière en biais ou d'un étang rond. Un champ de décalage, un
 * vecteur par noeud d'un treillis (`steps` noeuds par mètre), que le relief ajoute au point qu'il
 * lit près de l'eau: la berge se pose sur la rive lissée.
 *
 * Calcul: la distance signée de chaque noeud au bord de l'eau de la grille (positive sur la
 * terre), puis la même distance floutée (noyau de Gauss de `blur` m): l'écart entre les deux est
 * ce qu'il faut retirer aux marches d'un escalier et aux coins pour une rive lissée. Le point lu,
 * déjà déplacé par les limites adoucies (coins entamés, ondulation), glisse encore de cet écart le
 * long de la pente de la distance, sans que la rive s'écarte de plus de `reach` du bord des
 * cases. Une case d'eau ou de terre d'une case de large (rigole, langue de terre) ne perd jamais
 * sa largeur. Rien ne bouge contre un sol au bord droit (pont, gué, quai, bâtiment): le maillage
 * y rejoint ses marches sans fente. Le décalage s'éteint en s'éloignant de l'eau (`fade`), assez
 * lentement pour que le sol ne se replie pas.
 *
 * Affaire d'affichage seulement: la simulation, les collisions et les cases où l'on marche
 * restent sur la grille. Logique pure et déterministe: l'hôte et l'invité voient la même rive,
 * continue d'une tuile à l'autre (le champ est celui du lieu). Données: `bank.round` de
 * `reglages-relief.ts`.
 */

/** Ce que le champ lit du lieu. */
export interface ShoreSource {
  readonly width: number;
  readonly height: number;
  /** La case est de l'eau. */
  water(index: number): boolean;
  /** La case garde ses bords droits (sol rigide, nature cachée): rien ne bouge autour d'elle. */
  fixed(index: number): boolean;
  /** Décalage du point lu par les limites adoucies (`EdgeField`) au point (x, y), en mètres. */
  shift(x: number, y: number): readonly [number, number];
}

export interface ShoreSettings {
  /** Noeuds du treillis par mètre (1 à 4). */
  readonly steps: number;
  /** Écart type du flou de la distance (m): plus grand, des paliers plus longs s'effacent. */
  readonly blur: number;
  /** Écart maximal entre la rive lissée et le bord des cases (m, moins d'une demi-case). */
  readonly reach: number;
  /** Distance au bord (m) où le décalage commence à s'éteindre, et où il est nul. */
  readonly fade: readonly [number, number];
}

/** Distance signée bornée (m): au-delà, la rive est trop loin pour compter. */
const CAP = 3;

export class ShoreField {
  readonly width: number;
  readonly height: number;
  readonly steps: number;
  private readonly columns: number;
  private readonly rows: number;
  /** Décalage de chaque noeud (x, y), en mètres. */
  private readonly offsets: Float32Array;
  /** Cases dont un noeud au moins est décalé. */
  private readonly active: Uint8Array;
  /** Distance signée de chaque noeud au bord de l'eau de la grille (m, positive sur la terre). */
  private readonly signed: Float32Array;
  /** Résultat du dernier `sample` (aucune allocation par appel). */
  ox = 0;
  oy = 0;

  constructor(source: ShoreSource, settings: ShoreSettings) {
    const { width, height } = source;
    const steps = settings.steps;
    if (!Number.isInteger(steps) || steps < 1 || steps > 4)
      throw new Error('rives: `steps` de 1 à 4');
    if (!(settings.reach >= 0 && settings.reach < 0.5))
      throw new Error('rives: `reach` hors de [0, 0,5[');
    if (!(settings.blur > 0 && settings.blur <= 1)) throw new Error('rives: `blur` hors de ]0, 1]');
    this.width = width;
    this.height = height;
    this.steps = steps;
    const vw = width * steps + 1;
    const vh = height * steps + 1;
    this.columns = vw;
    this.rows = vh;
    this.offsets = new Float32Array(vw * vh * 2);
    this.active = new Uint8Array(width * height);
    const signed = new Float32Array(vw * vh).fill(CAP);
    this.signed = signed;
    const n = width * height;
    const wet = new Uint8Array(n);
    let any = false;
    for (let i = 0; i < n; i++)
      if (source.water(i)) {
        wet[i] = 1;
        any = true;
      }
    if (!any) return;
    const wetAt = (cx: number, cy: number): number =>
      cx < 0 || cy < 0 || cx >= width || cy >= height ? -1 : (wet[cy * width + cx] ?? 0);

    // Cases étroites: de l'eau (ou de la terre) bordée de l'autre des deux côtés d'un axe.
    const thin = new Uint8Array(n);
    for (let cy = 0; cy < height; cy++)
      for (let cx = 0; cx < width; cx++) {
        const own = wetAt(cx, cy);
        const other = 1 - own;
        if (
          (wetAt(cx - 1, cy) === other && wetAt(cx + 1, cy) === other) ||
          (wetAt(cx, cy - 1) === other && wetAt(cx, cy + 1) === other)
        )
          thin[cy * width + cx] = 1;
      }

    // Distance (cases, bornée) de chaque case à une case de l'autre sorte: on ne calcule la
    // distance fine qu'au bord.
    const near = new Uint8Array(n).fill(255);
    const queue: number[] = [];
    for (let cy = 0; cy < height; cy++)
      for (let cx = 0; cx < width; cx++) {
        const own = wetAt(cx, cy);
        if (
          (cx > 0 && wetAt(cx - 1, cy) !== own) ||
          (cx < width - 1 && wetAt(cx + 1, cy) !== own) ||
          (cy > 0 && wetAt(cx, cy - 1) !== own) ||
          (cy < height - 1 && wetAt(cx, cy + 1) !== own)
        ) {
          near[cy * width + cx] = 0;
          queue.push(cy * width + cx);
        }
      }
    // Le tableau grandit pendant le parcours: l'itérateur suit sa longueur (parcours en largeur).
    for (const i of queue) {
      const d = (near[i] ?? 0) + 1;
      if (d > CAP + 2) continue;
      const cx = i % width;
      const cy = Math.floor(i / width);
      const around = [
        cx > 0 ? i - 1 : -1,
        cx < width - 1 ? i + 1 : -1,
        cy > 0 ? i - width : -1,
        cy < height - 1 ? i + width : -1,
      ];
      for (const j of around) {
        if (j < 0) continue;
        if ((near[j] ?? 0) > d) {
          near[j] = d;
          queue.push(j);
        }
      }
    }

    // Distance signée exacte au bord de l'eau de la grille, à chaque noeud (positive sur la terre).
    const unit = 1 / steps;
    const reachCells = CAP;
    for (let vy = 0; vy < vh; vy++)
      for (let vx = 0; vx < vw; vx++) {
        const x = vx * unit;
        const y = vy * unit;
        const cx = Math.min(width - 1, Math.floor(x));
        const cy = Math.min(height - 1, Math.floor(y));
        const own = wet[cy * width + cx] ?? 0;
        if ((near[cy * width + cx] ?? 255) > CAP + 1) {
          signed[vy * vw + vx] = own === 1 ? -CAP : CAP;
          continue;
        }
        // Distance à la plus proche case de l'autre sorte (celle de la case du noeud est nulle).
        let least = CAP * CAP;
        for (let qy = cy - reachCells; qy <= cy + reachCells; qy++)
          for (let qx = cx - reachCells; qx <= cx + reachCells; qx++) {
            const w = wetAt(qx, qy);
            if (w < 0 || w === own) continue;
            const ex = Math.max(qx - x, 0, x - qx - 1);
            const ey = Math.max(qy - y, 0, y - qy - 1);
            least = Math.min(least, ex * ex + ey * ey);
          }
        const d = Math.sqrt(least);
        signed[vy * vw + vx] = own === 1 ? -d : d;
      }

    // Flou de Gauss séparable de la distance signée.
    const sigma = settings.blur * steps;
    const radius = Math.ceil(sigma * 2.5);
    const kernel: number[] = [];
    let total = 0;
    for (let k = -radius; k <= radius; k++) {
      const w = Math.exp(-(k * k) / (2 * sigma * sigma));
      kernel.push(w);
      total += w;
    }
    for (let k = 0; k < kernel.length; k++) kernel[k] = (kernel[k] ?? 0) / total;
    const pass = new Float32Array(vw * vh);
    const blurred = new Float32Array(vw * vh);
    // Loin du bord, la distance est bornée et plate: le flou n'y change rien.
    const [fadeFrom, fadeTo] = settings.fade;
    for (let vy = 0; vy < vh; vy++)
      for (let vx = 0; vx < vw; vx++) {
        const vi = vy * vw + vx;
        if (Math.abs(signed[vi] ?? CAP) >= CAP) {
          pass[vi] = signed[vi] ?? CAP;
          continue;
        }
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const qx = Math.min(vw - 1, Math.max(0, vx + k));
          sum += (signed[vy * vw + qx] ?? 0) * (kernel[k + radius] ?? 0);
        }
        pass[vi] = sum;
      }
    for (let vy = 0; vy < vh; vy++)
      for (let vx = 0; vx < vw; vx++) {
        const vi = vy * vw + vx;
        if (Math.abs(signed[vi] ?? CAP) >= fadeTo + unit) continue;
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const qy = Math.min(vh - 1, Math.max(0, vy + k));
          sum += (pass[qy * vw + vx] ?? 0) * (kernel[k + radius] ?? 0);
        }
        blurred[vi] = sum;
      }

    // Décalage de chaque noeud proche du bord.
    for (let vy = 1; vy < vh - 1; vy++)
      for (let vx = 1; vx < vw - 1; vx++) {
        const vi = vy * vw + vx;
        const s = signed[vi] ?? 0;
        if (Math.abs(s) >= fadeTo) continue;
        // Les quatre cases autour du noeud: aucune au bord droit, et le flou ne mange pas une
        // case étroite.
        const west = Math.floor((vx - 1) / steps);
        const east = Math.min(width - 1, Math.floor(vx / steps));
        const north = Math.floor((vy - 1) / steps);
        const south = Math.min(height - 1, Math.floor(vy / steps));
        let blocked = false;
        let thinWet = false;
        let thinDry = false;
        for (const cy of [north, south])
          for (const cx of [west, east]) {
            const i = cy * width + cx;
            if (source.fixed(i)) blocked = true;
            if (thin[i] === 1) {
              if (wet[i] === 1) thinWet = true;
              else thinDry = true;
            }
          }
        if (blocked) continue;
        // Le point lu est déjà déplacé par les limites adoucies (coins entamés, ondulation): la
        // rive garde ce décalage et y ajoute ce que le flou retire aux marches, sans s'écarter
        // de plus de `reach` du bord des cases.
        const x = vx * unit;
        const y = vy * unit;
        let correction = (blurred[vi] ?? 0) - s;
        // Une case d'eau étroite ne devient pas de la terre, ni l'inverse.
        if (thinWet && correction > 0) correction = 0;
        if (thinDry && correction < 0) correction = 0;
        const [ex, ey] = source.shift(x, y);
        const read = this.signedAt(x + ex, y + ey);
        const target = Math.min(
          s + settings.reach,
          Math.max(s - settings.reach, read + correction),
        );
        const delta = target - read;
        if (Math.abs(delta) < 1e-4) continue;
        const fade =
          Math.abs(s) <= fadeFrom ? 1 : 1 - (Math.abs(s) - fadeFrom) / (fadeTo - fadeFrom);
        // Pente de la distance floutée: vers la terre.
        const gx = (blurred[vi + 1] ?? 0) - (blurred[vi - 1] ?? 0);
        const gy = (blurred[vi + vw] ?? 0) - (blurred[vi - vw] ?? 0);
        const g = Math.hypot(gx, gy);
        if (g < 1e-6) continue;
        const k = (delta * fade) / g;
        this.offsets[vi * 2] = gx * k;
        this.offsets[vi * 2 + 1] = gy * k;
        for (let cy = Math.max(0, north); cy <= south; cy++)
          for (let cx = Math.max(0, west); cx <= east; cx++) this.active[cy * width + cx] = 1;
      }
  }

  /**
   * Distance signée au bord de l'eau de la grille au point (x, y) (m, positive sur la terre,
   * bornée à 3): interpolation des quatre noeuds autour du point.
   */
  signedAt(x: number, y: number): number {
    const gx = Math.min(this.columns - 1.001, Math.max(0, x * this.steps));
    const gy = Math.min(this.rows - 1.001, Math.max(0, y * this.steps));
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    const i = iy * this.columns + ix;
    const j = i + this.columns;
    const s = this.signed;
    return (
      (s[i] ?? CAP) * (1 - fx) * (1 - fy) +
      (s[i + 1] ?? CAP) * fx * (1 - fy) +
      (s[j] ?? CAP) * (1 - fx) * fy +
      (s[j + 1] ?? CAP) * fx * fy
    );
  }

  /**
   * Décalage du point lu en (x, y), rangé dans `ox` et `oy` (m): interpolation des quatre
   * noeuds autour du point. Rend faux (et 0, 0) là où rien ne bouge.
   */
  sample(x: number, y: number): boolean {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (
      cx < 0 ||
      cy < 0 ||
      cx >= this.width ||
      cy >= this.height ||
      this.active[cy * this.width + cx] !== 1
    ) {
      this.ox = 0;
      this.oy = 0;
      return false;
    }
    const gx = x * this.steps;
    const gy = y * this.steps;
    const ix = Math.min(this.columns - 2, Math.floor(gx));
    const iy = Math.min(this.rows - 2, Math.floor(gy));
    const fx = gx - ix;
    const fy = gy - iy;
    const i = (iy * this.columns + ix) * 2;
    const j = i + this.columns * 2;
    const o = this.offsets;
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    this.ox = (o[i] ?? 0) * w00 + (o[i + 2] ?? 0) * w10 + (o[j] ?? 0) * w01 + (o[j + 2] ?? 0) * w11;
    this.oy =
      (o[i + 1] ?? 0) * w00 + (o[i + 3] ?? 0) * w10 + (o[j + 1] ?? 0) * w01 + (o[j + 3] ?? 0) * w11;
    return true;
  }
}
