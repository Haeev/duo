// Le haut de l'écran mesuré dans la page: qui y est, avec quelle taille, et qui croise qui. Un élément
// absent ou sans taille est une erreur, jamais un croisement de moins.
import { probeCall } from './contenu';
import { TEXTS } from '../../src/interface/textes';
import type { Side } from './duo';

/** Ce qu'on mesure en haut de l'écran; chacun doit être là, avec une taille, quand on l'attend. */
export const PARTS = {
  avis: '.notice',
  rappel: '.decision-rappel',
  fête: '.annonce',
  horloge: '.hud-clock',
  gain: '.hud-clock > .purse__gain',
  besoins: '.needs',
  endurance: '.stamina',
  niveau: '.lpl-quilles .lpl-quilles-niveau',
  score: '.lpl-quilles .lpl-quilles-score',
  'titre de scène': '.scene-say > .scene-title',
  tronc: '.lpl-quilles .lpl-quilles-tronc',
  réplique: '.lpl-quilles .lpl-quilles-replique',
  'avis de scène': '.scene-missed',
  consignes: '.scene-layer > .scene-card',
  barre: '.toolbar',
  consigne: '.lpl-quilles .lpl-quilles-consigne',
  jauge: '.lpl-quilles .lpl-quilles-jauge',
} as const;
export type Part = keyof typeof PARTS | 'personnage';

/** Tient ces éléments montrés (ou cachés), quoi qu'en dise le jeu à chaque image; `null`: les rend. */
export async function pin(side: Side, shown: Partial<Record<Part, boolean>>): Promise<void> {
  await side.game().evaluate(
    ([parts, wanted]) => {
      for (const [name, on] of Object.entries(wanted)) {
        const node = document.querySelector<HTMLElement>(
          `.lpl-ui > ${(parts as Record<string, string>)[name] ?? '?'}`,
        );
        if (node === null) throw new Error(`absent: ${name}`);
        Reflect.deleteProperty(node, 'hidden');
        node.hidden = !on;
        Object.defineProperty(node, 'hidden', {
          get: () => !on,
          set: () => undefined,
          configurable: true,
        });
      }
    },
    [PARTS, shown] as const,
  );
}

/** Taille d'interface tenue, comme le réglage du carnet la pose à chaque image. */
export async function scaleTo(side: Side, zoom: number): Promise<void> {
  await side.game().evaluate((value) => {
    const style = document.querySelector<HTMLElement>('.lpl-ui')?.style;
    if (style === undefined) throw new Error('interface');
    Reflect.deleteProperty(style, 'zoom');
    style.setProperty('zoom', String(value));
    Object.defineProperty(style, 'zoom', {
      get: () => String(value),
      set: () => undefined,
      configurable: true,
    });
  }, zoom);
}

/** La plus longue date de l'horloge, tenue: le HUD écrit la sienne dans un dernier élément caché. */
export async function longestDate(side: Side): Promise<void> {
  const days = Object.values(TEXTS.clock.seasons).map((season) => `14 ${season}`);
  const said = days.reduce((a, b) => (b.length > a.length ? b : a));
  await side.game().evaluate((text) => {
    const day = document.querySelector('.lpl-ui .hud-clock__day');
    const shown = day?.lastElementChild;
    if (day === null || shown === null || shown === undefined) throw new Error('date');
    const spare = document.createElement('span');
    spare.hidden = true;
    day.append(spare);
    shown.textContent = text;
  }, said);
}

/** Les paires qui se croisent parmi ces éléments, et ceux qui sortent de l'écran. */
export async function crossings(
  side: Side,
  index: number,
  wanted: readonly Part[],
): Promise<string[]> {
  // Deux relevés du rappel et de la file au moins.
  await side.page.waitForTimeout(700);
  const body = (await side.world())?.players[index]?.body;
  if (body === undefined) throw new Error('joueur');
  const at = async (height: number): Promise<{ x: number; y: number }> => {
    const p = (await probeCall(side, 'project', body.x, body.y, height)) as {
      x: number;
      y: number;
    };
    return p;
  };
  const [feet, head] = [await at(0), await at(1.9)];
  const half = (feet.y - head.y) * 0.25;
  return await side.game().evaluate(
    ([parts, names, person]) => {
      const boxes = names.map((name) => {
        if (name === 'personnage') return { name, ...person };
        const node = document.querySelector<HTMLElement>(`.lpl-ui > ${parts[name]}`);
        const b = node?.getBoundingClientRect();
        if (b === undefined || b.width < 20 || b.height < 5)
          throw new Error(`sans taille: ${name}`);
        // Ce qui dépasse du cadre compte aussi: les médaillons grossissent quand un besoin est à zéro.
        const all = [
          b,
          ...[...(node?.children ?? [])]
            // La pastille d'argent se mesure à part (`gain`).
            .filter((c) => !c.matches('.purse__gain'))
            .map((c) => c.getBoundingClientRect()),
        ].filter((r) => r.width > 0 && r.height > 0);
        return {
          name,
          left: Math.min(...all.map((r) => r.left)),
          right: Math.max(...all.map((r) => r.right)),
          top: Math.min(...all.map((r) => r.top)),
          bottom: Math.max(...all.map((r) => r.bottom)),
        };
      });
      const out = boxes
        .filter((b) => b.left < 0 || b.top < -4 || b.right > innerWidth || b.bottom > innerHeight)
        .map((b) => `${b.name} hors de l'écran`);
      boxes.forEach((a, i) => {
        for (const b of boxes.slice(i + 1))
          if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            out.push(`${a.name} et ${b.name}`);
      });
      return out;
    },
    [
      PARTS,
      wanted,
      { left: feet.x - half, right: feet.x + half, top: head.y, bottom: feet.y },
    ] as const,
  );
}

/**
 * Les têtes (les deux joueurs, chaque habitant dehors) que cet élément cache, et le reste de l'écran
 * qu'il croise. Lit les corps à l'image même où la boîte se mesure.
 */
export async function hiddenBy(
  side: Side,
  selector: string,
  others: readonly string[],
): Promise<string[]> {
  const world = await side.world();
  if (world === null) throw new Error('monde');
  const villagers = Object.entries(world.places[world.common.place]?.villagers ?? {});
  const bodies = [
    ...world.players.map((p, i) => ({ name: `joueur ${String(i)}`, body: p.body })),
    ...villagers
      .filter(([, v]) => v.life?.presence !== 'away' && v.life?.presence !== 'inside')
      .map(([name, v]) => ({ name, body: v.body })),
  ];
  const heads: { name: string; x: number; top: number; bottom: number }[] = [];
  for (const { name, body } of bodies) {
    const [low, high] = [
      (await probeCall(side, 'project', body.x, body.y, 1.4)) as { x: number; y: number } | null,
      (await probeCall(side, 'project', body.x, body.y, 1.9)) as { x: number; y: number } | null,
    ];
    if (low !== null && high !== null) heads.push({ name, x: high.x, top: high.y, bottom: low.y });
  }
  return await side.game().evaluate(
    ([css, seen, rest]) => {
      const box = document.querySelector(css)?.getBoundingClientRect();
      if (box === undefined || box.height < 5) throw new Error('avis sans taille');
      const inside = seen.filter(
        (h) => h.x > box.left && h.x < box.right && h.bottom > box.top && h.top < box.bottom,
      );
      const crossed = rest.filter((one) => {
        const node = document.querySelector<HTMLElement>(one);
        const b = node?.getBoundingClientRect();
        if (node === null || node.hidden || b === undefined || b.width === 0) return false;
        return b.left < box.right && box.left < b.right && b.top < box.bottom && box.top < b.bottom;
      });
      return [...inside.map((h) => `tête de ${h.name}`), ...crossed];
    },
    [selector, heads, others] as const,
  );
}
