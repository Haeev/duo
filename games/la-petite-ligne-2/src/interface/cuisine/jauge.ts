/**
 * La jauge d'un geste de cuisine et ses pictos, dessinés de la même façon au livre de recettes
 * d'Aubrune (`index.ts`) et pendant un service de restaurant (`../service/`): une jauge, des points,
 * la touche à faire.
 */
import type { Minigame } from '../../simulation/cuisine/minijeu';
import { COOK_TEXTS } from './textes';

const S =
  'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
/** Pictos de la cuisine (créations du studio): gestes et postes. */
export const PICTOS: Readonly<Record<string, string>> = {
  chop: `<path ${S} d="M4 20L16 8l3 3L7 23zM16 8l3-5 2 2-2 6"/>`,
  stir: `<g ${S}><path d="M4 12h16a8 7 0 0 1-16 0z"/><path d="M14 3l-3 9"/><path d="M8 8c2-1 6-1 8 0"/></g>`,
  heat: `<path ${S} d="M12 3c3 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 3 3 3 0-3-1-5 0-8z"/>`,
  season: `<g ${S}><path d="M8 10h8v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z"/><path d="M9 10l1-5h4l1 5"/><path d="M5 4h.01M3 7h.01M6 1h.01"/></g>`,
  plate: `<g ${S}><ellipse cx="12" cy="14" rx="10" ry="5"/><ellipse cx="12" cy="13" rx="5" ry="2"/></g>`,
  stove: `<g ${S}><path d="M5 20h14M7 20v-4h10v4"/><path d="M12 13c2-2 2-4 0-7-2 3-2 5 0 7z"/></g>`,
  kitchen: `<g ${S}><path d="M4 10h16v4a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z"/><path d="M2 10h20M9 6c0-2 2-2 2-4M14 6c0-2 2-2 2-4"/></g>`,
  oven: `<g ${S}><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="6" y="9" width="12" height="9" rx="1"/><path d="M7 6h.01M11 6h.01"/></g>`,
  counter: `<g ${S}><rect x="2" y="13" width="20" height="4" rx="1"/><path d="M6 13l7-9 2 2-5 7"/></g>`,
  workbench: `<g ${S}><path d="M3 10h18M5 10v10M19 10v10"/></g>`,
  duo: `<g ${S}><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20c0-4 3-6 6-6s6 2 6 6M10 20c0-4 3-6 6-6s6 2 6 6"/></g>`,
  star: `<path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z"/>`,
  hunger: `<g ${S}><path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M9 7c0-2 2-2 2-4M14 7c0-2 2-2 2-4"/></g>`,
  book: `<g ${S}><path d="M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-7a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h7z"/></g>`,
};

export function cookPicto(id: string, cls = ''): string {
  return `<svg class="lpl-cook-p ${cls}" viewBox="0 0 24 24" aria-hidden="true">${PICTOS[id] ?? ''}</svg>`;
}

/** Jauge, points, touches et note du geste en cours, en HTML. */
export function gaugeHtml(game: Minigame, keyLabel: (code: string) => string): string {
  const v = game.view();
  const pct = (x: number): string => `${(Math.max(0, Math.min(1, x)) * 100).toFixed(1)}%`;
  let inner = '';
  switch (v.kind) {
    case 'chop':
      inner = `<i class="lpl-cook-beat" style="left:${pct(v.gauge)}"></i><i class="lpl-cook-target" style="left:0"></i><i class="lpl-cook-target" style="left:100%"></i>`;
      break;
    case 'stir':
    case 'plate':
      inner = `<i class="lpl-cook-fill" style="width:${pct(v.kind === 'plate' ? v.gauge : v.gauge)}"></i>`;
      break;
    case 'heat':
    case 'season':
      if (v.zone !== null && v.sweet !== null)
        inner += `<i class="lpl-cook-zone" style="left:${pct(v.zone.from)};width:${pct(v.zone.to - v.zone.from)}"></i><i class="lpl-cook-sweet" style="left:${pct(v.sweet.from)};width:${pct(v.sweet.to - v.sweet.from)}"></i>`;
      inner +=
        v.kind === 'heat'
          ? `<i class="lpl-cook-fill hot" style="width:${pct(v.gauge)}"></i>`
          : `<i class="lpl-cook-needle" style="left:${pct(v.gauge)}"></i>`;
      break;
  }
  let keys: string;
  if (v.kind === 'stir')
    keys = ['KeyA', 'KeyD']
      .map((code) => `<kbd class="${v.expect === code ? 'on' : ''}">${keyLabel(code)}</kbd>`)
      .join('');
  else if (v.kind === 'plate')
    keys = v.arrows
      .map(
        (code, i) =>
          `<kbd class="${i < v.done ? 'ok' : i === v.done ? 'on' : ''}">${keyLabel(code)}</kbd>`,
      )
      .join('');
  else keys = `<kbd class="on">${keyLabel('Space')}</kbd>`;
  const mark =
    v.lastMark !== null && v.lastMarkAge < 0.7
      ? `<span class="lpl-cook-mark g${String(v.lastMark)}">${COOK_TEXTS.marks[v.lastMark] ?? ''}</span>`
      : '';
  const dots = Array.from(
    { length: v.count },
    (_, i) => `<i class="${i < v.done ? 'on' : ''}"></i>`,
  ).join('');
  return `<div class="lpl-cook-gauge${v.leadIn ? ' lead' : ''}">${inner}</div>
    <div class="lpl-cook-dots">${dots}</div>
    <div class="lpl-cook-keys">${keys}<span>${v.dropped ? COOK_TEXTS.dropped : (COOK_TEXTS.hints[v.kind] ?? '')}</span></div>${mark}`;
}
