// Budget par vue à chaque point du graphe des grands lieux (audit du 2026-12-28, C70, C71; relecture
// JR10): la suite rapide n'essaie que les plus chargés (`tests/rendu/budget-vues.test.ts`,
// `ville.test.ts`); ce balayage dit s'ils le sont encore. Il affiche les pires vues.
//   pnpm test:longues budget-points-de-vue
import { describe, expect, it } from 'vitest';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import { gameContent } from '../aides';
import { openHautefonte } from '../aides-hautefonte';
import { DECOR_CALLS, DECOR_CEILING } from '../rendu/plafonds';
import { buildPlaceView } from '../rendu/vue-aubrune';

describe.each(['aubrune', 'hautefonte'])('%s: tous les points du graphe, vue de 28 m', (id) => {
  it('tient les plafonds du décor', async () => {
    const content = id === 'aubrune' ? gameContent() : await openHautefonte();
    const place = content.places[id];
    if (place === undefined) throw new Error(`${id} absent`);
    const { map } = place;
    const south = map.outdoor === undefined ? map.height : map.outdoor.y + map.outdoor.h;
    const nodes = Object.entries(map.graph?.nodes ?? {}).filter(([, n]) => n.y < south);
    const view = await buildPlaceView(content, id);
    const rows: { point: string; minutes: number; triangles: number; appels: number }[] = [];
    for (const [point, { x, y }] of nodes)
      for (const minutes of [450, 720, 1080, 1350]) {
        view.look(x, y, 28, minutes);
        const { triangles, calls } = view.count();
        rows.push({ point, minutes, triangles: Math.round(triangles), appels: calls });
      }
    const worst = (key: 'triangles' | 'appels'): typeof rows =>
      [...rows].sort((a, b) => b[key] - a[key]).slice(0, 8);
    const share = INK_SETTINGS.budget.decor;
    const over = new Set(rows.filter((r) => r.triangles > share).map((r) => r.point));
    const list = (key: 'triangles' | 'appels'): string =>
      worst(key)
        .map((r) => `  ${r.point} à ${String(r.minutes)}: ${String(r[key])} ${key}`)
        .join('\n');
    process.stdout.write(
      `${id}: ${String(nodes.length)} points, ${String(over.size)} au-dessus de ${String(share)} triangles\n${list('triangles')}\n${list('appels')}\n`,
    );
    // Un tour complet aux points les plus chargés (JH03): le tri d'une rotation garde de l'avance.
    const turning = [...new Set(worst('triangles').map((row) => row.point))].map((point) => {
      const row = worst('triangles').find((r) => r.point === point);
      const at = map.graph?.nodes[point];
      if (row === undefined || at === undefined) throw new Error(point);
      const turn = [...view.spin(at.x, at.y, 28, row.minutes)].map((c) => c.triangles);
      return { point, triangles: Math.round(Math.max(...turn)) };
    });
    process.stdout.write(
      `caméra qui tourne:\n${turning.map((t) => `  ${t.point}: ${String(t.triangles)} triangles`).join('\n')}\n`,
    );
    for (const { point, triangles } of turning)
      expect(triangles, `${point}, caméra qui tourne`).toBeLessThanOrEqual(
        DECOR_CEILING[id] ?? share,
      );
    expect(worst('triangles')[0]?.triangles).toBeLessThanOrEqual(DECOR_CEILING[id] ?? share);
    expect(worst('appels')[0]?.appels).toBeLessThanOrEqual(DECOR_CALLS);
  });
});
