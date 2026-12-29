// Ce que montrent les modèles livrés et ce que le plan laisse marcher: la terre du coteau du tunnel
// (KE01), les vantaux, la chaîne et le cadenas du portillon de la berge (KD03, KE02, KE06).
import { describe, expect, it } from 'vitest';
import { bodyCollides } from '../src/simulation/noyau/grille';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import { LANDMARK_LOOKS } from '../src/rendu/lieu/reglages-files';
import { newSim } from './aides';
import { trianglesDe, type Sommet, type Triangle } from './aides-glb';
import { contentWith } from './aides-l3';

const CONTENT = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});

describe('KE01: le coteau du tunnel', () => {
  // Posé comme `along-rail`: au repère, l'axe z vers le début du dernier tronçon de voie.
  const cap = Math.atan2(356 - 362, 70 - 52);
  const [c, s] = [Math.cos(cap), Math.sin(cap)];
  const enfonce = LANDMARK_LOOKS.portail?.sink ?? 0;
  const modele = trianglesDe('aubrune-ouvrages.glb', 'tunnel-portal');
  const terre: Triangle[] = [...(modele.get('gazon') ?? []), ...(modele.get('terre') ?? [])];

  /** Hauteur de la terre au-dessus du sol en (x, y) de la carte; 0: aucune. */
  const hauteur = (x: number, y: number): number => {
    const mx = (x - 362) * c - (y - 50.5) * s;
    const mz = (x - 362) * s + (y - 50.5) * c;
    // Sous l'arc: le coteau passe au-dessus de la bouche.
    if (Math.abs(mx) < 2.6 && mz < 0.5) return 0;
    let haut = 0;
    for (const [p, q, r] of terre) {
      const d = (q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((mx - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (mz - p[2])) / d;
      const w = ((q[0] - p[0]) * (mz - p[2]) - (mx - p[0]) * (q[2] - p[2])) / d;
      if (u >= 0 && w >= 0 && u + w <= 1)
        haut = Math.max(haut, p[1] + u * (q[1] - p[1]) + w * (r[1] - p[1]) - enfonce);
    }
    return haut;
  };

  it('nulle part on ne tient avec plus de 15 cm de terre sous le corps', () => {
    const b = currentBlockers(CONTENT, newSim(CONTENT).world);
    if (b === null) throw new Error('obstacles absents');
    const { radius } = CONTENT.settings.movement;
    expect(terre.length).toBeGreaterThan(100);
    expect(hauteur(371.5, 55.5)).toBeGreaterThan(1);
    const dedans = new Set<string>();
    for (let x = 344; x < 380; x += 0.2)
      for (let y = 46; y < 64; y += 0.2)
        if (!bodyCollides(b, x, y, radius) && hauteur(x, y) > 0.15)
          dedans.add(`${String(Math.floor(x))};${String(Math.floor(y))}`);
    expect([...dedans]).toEqual([]);
  });
});

describe('le portillon de la berge', () => {
  const lire = (nom: string, matiere: string): Sommet[] =>
    (trianglesDe('aubrune-verrous.glb', nom).get(matiere) ?? []).flat();
  /** Les vantaux ouverts, planches seules: dos au pilier (x 0,605), de la charnière vers la berge. */
  const planches = lire('wicket-mill-open', 'bois');

  it('KD03: ouverts, les vantaux tiennent dans les cases que les murets arrêtent', () => {
    expect(planches.length).toBeGreaterThan(20);
    // Emprise de 3 cases sur 1, la case du milieu est le passage: rien de plein n'y entre.
    expect(Math.min(...planches.map(([x]) => Math.abs(x)))).toBeGreaterThanOrEqual(0.5);
    expect(Math.max(...planches.map(([, , z]) => Math.abs(z)))).toBeLessThanOrEqual(0.5);
  });

  it('KE02: ouvert, ni la chaîne ni le cadenas ne sont pris dans un vantail ou un pilier', () => {
    const pris = lire('wicket-mill-open', 'metal').filter(([x, y, z]) => {
      const u = Math.abs(x);
      const planche = u > 0.55 && u < 0.596 && z > -0.45 && z < 0.119;
      // Les gonds (y 0,87 à 0,92) sont scellés dans le pilier, le piton de 5 mm.
      const pilier = u > 0.62 && z < 0.144 && (y < 0.86 || y > 0.93);
      return planche || pilier;
    });
    expect(pris).toEqual([]);
  });

  it('KE02: ouvert, la chaîne et son cadenas pendent à la face d’un pilier', () => {
    const pendus = lire('wicket-mill-open', 'metal').filter(([, y]) => y < 0.8);
    expect(pendus.length).toBeGreaterThan(10);
    for (const [x, , z] of pendus) {
      expect(Math.abs(x)).toBeGreaterThan(0.605);
      expect(Math.abs(x)).toBeLessThan(0.905);
      expect(z).toBeGreaterThanOrEqual(0.15);
    }
  });

  it('KE06: fermé, le cadenas pend au joint des deux vantaux', () => {
    // Le corps de laiton: tout le métal sous les pentures.
    const corps = lire('wicket-mill', 'metal').filter(([, y]) => y < 0.81);
    const xs = corps.map(([x]) => x);
    expect(corps.length).toBeGreaterThan(10);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(0, 2);
  });

  it.each(['wicket-mill', 'wicket-mill-open'])(
    'KE06: %s, les pentures tiennent aux piliers',
    (nom) => {
      for (const cote of [-1, 1]) {
        const penture = lire(nom, 'metal').filter(
          ([x, y]) => y > 0.86 && y < 0.92 && x * cote > 0.45,
        );
        expect(Math.max(...penture.map(([x]) => x * cote))).toBeGreaterThan(0.605);
      }
    },
  );
});
