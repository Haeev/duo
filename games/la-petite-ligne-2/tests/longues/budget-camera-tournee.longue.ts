// Le décor pendant que la caméra bouge, à chaque point chargé d'Aubrune (JH03, JI01): l'arrêt à huit
// lacets, un tour dans chaque sens, un tour en marchant et en courant, le glissé à la souris, et le
// zoom qui dépasse un instant sa borne. Aux trois heures où les ombres sont longues ou hautes.
//   pnpm test:longues budget-camera-tournee
import { expect, it } from 'vitest';
import { gameCameraSettings } from '../../src/rendu/moteur';
import { gameContent } from '../aides';
import { DECOR_TARGET } from '../rendu/plafonds';
import { HOT } from '../rendu/points-charges';
import { buildPlaceView } from '../rendu/vue-aubrune';

it('tient la cible à l’arrêt à tout lacet, et de toutes les façons de tourner', async () => {
  const content = gameContent();
  const view = await buildPlaceView(content, 'aubrune');
  const { maxWidth, zoomOvershoot, yawSpeedDeg, defaultYawDeg } = gameCameraSettings('encre');
  const { walkSpeed, runSpeed } = content.settings.movement;
  const step = yawSpeedDeg / 30;
  const ways = {
    'autre sens': { degrees: -step },
    'en marchant': { degrees: step, walk: walkSpeed / 30 },
    'en courant': { degrees: -step, walk: runSpeed / 30 },
    'à la souris, 12 degrés par image': { degrees: 12 },
    'à la souris, 40 degrés par image': { degrees: -40 },
    'sens de départ': { degrees: step },
  };
  const worst = new Map<string, { triangles: number; where: string }>();
  const note = (way: string, triangles: number, where: string): void => {
    if (triangles > (worst.get(way)?.triangles ?? 0))
      worst.set(way, { triangles: Math.round(triangles), where });
  };
  for (const [name, x, y] of HOT)
    for (const minutes of [450, 720, 1080]) {
      const where = `${name} à ${String(minutes)}`;
      for (let turned = 0; turned < 360; turned += 45) {
        // Arrivé là par un autre chemin, puis arrêté: les tris d'avance sont rendus.
        view.look(x, y, maxWidth, minutes);
        view.look(x, y, maxWidth, minutes, defaultYawDeg + turned);
        let still = view.count();
        for (let i = 0; i < 34; i++) still = view.count();
        note('à l’arrêt', still.triangles, `${where}, lacet ${String(defaultYawDeg + turned)}`);
      }
      for (const [way, how] of Object.entries(ways))
        for (const { triangles } of view.spin(x, y, maxWidth, minutes, how))
          note(way, triangles, where);
      for (const degrees of [step, -step])
        for (const { triangles } of view.spin(x, y, maxWidth * (1 + zoomOvershoot), minutes, {
          degrees,
        }))
          note('zoom tenu au-delà de sa borne', triangles, where);
    }
  const rows = [...worst].map(([way, w]) => `  ${way}: ${String(w.triangles)} (${w.where})`);
  process.stdout.write(`aubrune, vue de ${String(maxWidth)} m:\n${rows.join('\n')}\n`);
  for (const [way, { triangles, where }] of worst)
    expect(triangles, `${way}, ${where}`).toBeLessThanOrEqual(DECOR_TARGET);
});
