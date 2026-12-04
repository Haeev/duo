// D'où se juge l'effacement (restes de la revue visuelle n° 2, 2026-12-04): au clocher, la vue du
// jeu de l'Atelier prenait le milieu de la pièce, où pend la cloche, pour un joueur, et la cloche
// s'effaçait à demeure. Dans une pièce, seul un joueur (le témoin posé) efface ce qui le cache.
import { describe, expect, it } from 'vitest';
import { Occlusion, occlusionSubject } from '../../src/rendu/occultation';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';

const AIM = { x: 2.5, y: 2.5 };
const WITNESS = { x: 2.5, y: 0.8 };
const AS_IN_GAME = { asInGame: true, hidePlayers: [true, true] as const };

describe('sujet de l’effacement', () => {
  it('en jeu, le joueur local; vue de plan, personne', () => {
    expect(occlusionSubject(null, true, AIM, null, 0)).toBe(AIM);
    expect(occlusionSubject({}, false, AIM, WITNESS, 0)).toBeNull();
  });

  it('vue du jeu dehors: le point visé tient lieu de joueur, comme avant', () => {
    expect(occlusionSubject(AS_IN_GAME, false, AIM, null, 0)).toBe(AIM);
  });

  it('vue du jeu dans une pièce: le témoin posé, jamais le point visé', () => {
    expect(occlusionSubject(AS_IN_GAME, true, AIM, WITNESS, 0)).toBeNull();
    const posed = { asInGame: true, hidePlayers: [false, true] as const };
    expect(occlusionSubject(posed, true, AIM, WITNESS, 0)).toBe(WITNESS);
  });

  it('la cloche au milieu de la pièce reste pleine tant qu’aucun joueur n’est derrière', () => {
    // Cloche de 1 m sur 1, 1,6 m de haut, au milieu d'une pièce de 5 m; caméra au sud, en plongée.
    const occlusion = new Occlusion();
    occlusion.add({ id: 'cloche', min: { x: 2, y: 0, z: 2 }, max: { x: 3, y: 1.6, z: 3 } });
    const toCamera = { x: 0, y: 0.7, z: 0.7 };
    const feet = (p: { x: number; y: number } | null): { x: number; y: number; z: number }[] =>
      p === null ? [] : [{ x: p.x, y: 0, z: p.y }];
    const dt = RENDER_SETTINGS.occlusion.fadeOutSeconds;
    occlusion.update(dt, feet(occlusionSubject(AS_IN_GAME, true, AIM, null, 0)), toCamera);
    expect(occlusion.isHidden('cloche')).toBe(false);
    // Un joueur au nord de la cloche (derrière elle pour la caméra): elle s'efface pour lui.
    const posed = { asInGame: true, hidePlayers: [false, true] as const };
    occlusion.update(dt, feet(occlusionSubject(posed, true, AIM, WITNESS, 0)), toCamera);
    expect(occlusion.isHidden('cloche')).toBe(true);
  });
});
