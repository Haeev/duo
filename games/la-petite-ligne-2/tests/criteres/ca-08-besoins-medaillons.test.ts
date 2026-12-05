// CA-08: une jauge qui passe sous 20 applique le malus du tableau 4.4 dans la seconde et s'affiche;
// au-dessus de 50, le médaillon s'affiche avec une étoile puis s'efface en 4 secondes; avec le
// réglage « besoins toujours visibles », les trois médaillons restent affichés.
// L'étoile est une règle de la feuille de style (`.need--bonus::after`), le HUD ne fait que poser la
// classe: on vérifie les deux. Le rendu pixel de l'étoile reste à voir en séance (check-list).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NeedsWatcher } from '../../src/interface/modeles';
import { UI_TUNING } from '../../src/interface/reglages';
import { modifiersOf } from '../../src/simulation/besoins/jauges';
import { wait } from '../aides-l3';
import { gameContent, newSim } from '../aides';

const content = gameContent();
const NEUTRAL = { hunger: 'neutral', sleep: 'neutral', hygiene: 'neutral' } as const;
const MID = { hunger: 40, sleep: 40, hygiene: 40 };

describe('CA-08: médaillons des besoins', () => {
  it('sous 20: le malus du tableau 4.4 joue dans la seconde, et le médaillon est visible', () => {
    const sim = newSim(content);
    // 20,02 points de faim, perte au repos de 2 points par minute: sous 20 en moins d'une seconde.
    sim.world.players[0].needs.hunger = 20.02;
    expect(modifiersOf(content, sim.world, 0).toolSpeed).toBeCloseTo(1.15, 6); // bien nourri
    const events = wait(sim, 1);
    expect(events).toContainEqual({ type: 'need_tier', player: 0, need: 'hunger', state: 'low' });
    expect(sim.world.players[0].needs.hunger).toBeLessThan(20);
    // Tableau 4.4, faim 1 à 20: vitesse à 80 %, gestes d'outil 25 % plus lents (sommeil bonus à 70: +10 %).
    const mods = modifiersOf(content, sim.world, 0);
    expect(mods.toolSpeed).toBeCloseTo(0.75, 6);
    expect(mods.speed).toBeCloseTo(0.8 * 1.1, 6);
    const watcher = new NeedsWatcher();
    const list = watcher.update(0, { ...MID, hunger: 19.9 }, { ...NEUTRAL, hunger: 'low' }, false);
    expect(list[0]?.visible).toBe(true);
    expect(list[0]?.low).toBe(true);
  });

  it('au-dessus de 50: le médaillon paraît avec son étoile, puis s’efface au bout de 4 secondes', () => {
    expect(UI_TUNING.tierShowMs).toBe(4000);
    const watcher = new NeedsWatcher();
    const needs = { ...MID, sleep: 55 };
    watcher.update(0, MID, NEUTRAL, false);
    const bonus = { ...NEUTRAL, sleep: 'bonus' } as const;
    const shown = watcher.update(100, needs, bonus, false);
    expect(shown[1]).toMatchObject({ need: 'sleep', state: 'bonus', visible: true, low: false });
    expect(watcher.update(100 + 3999, needs, bonus, false)[1]?.visible).toBe(true);
    expect(watcher.update(100 + 4000, needs, bonus, false)[1]?.visible).toBe(false);
    // Le HUD pose `need--bonus` sur ce palier, et la feuille de style dessine l'étoile dessus.
    const css = readFileSync(
      fileURLToPath(new URL('../../src/interface/interface.css', import.meta.url)),
      'utf8',
    );
    expect(css).toMatch(/\.need--bonus::after\s*\{[^}]*content:\s*'★'/);
    const hud = readFileSync(
      fileURLToPath(new URL('../../src/interface/hud.ts', import.meta.url)),
      'utf8',
    );
    expect(hud).toContain("toggle(node, 'need--bonus', n.state === 'bonus')");
  });

  it('« besoins toujours visibles »: les trois médaillons restent affichés, longtemps après', () => {
    const watcher = new NeedsWatcher();
    const bonus = { hunger: 'bonus', sleep: 'bonus', hygiene: 'bonus' } as const;
    const high = { hunger: 80, sleep: 80, hygiene: 80 };
    for (const at of [0, 5_000, 60_000, 600_000]) {
      const list = watcher.update(at, high, bonus, true);
      expect(list.map((n) => n.visible)).toEqual([true, true, true]);
    }
    // Sans le réglage, au même moment, plus rien ne s'affiche.
    expect(watcher.update(600_001, high, bonus, false).every((n) => !n.visible)).toBe(true);
  });
});
