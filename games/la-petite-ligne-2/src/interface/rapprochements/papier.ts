/**
 * Dessin d'un papier d'archives: du texte et du CSS, aucune image. L'allure (`look`) choisit la
 * matière, la police et l'en-tête; les champs soulignés sont les seules parties que l'on choisit.
 */
import type { ArchiveField } from '../../donnees/schemas/rapprochements';
import type { ArchiveView, PaperView } from '../../simulation/rapprochements/lecture';

/** Protège le HTML, et garde d'un seul tenant une heure (« 5 h 12 ») ou un signe et son mot. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')
    .replace(/(\d) h (?=\d)/g, '$1\u00a0h\u00a0')
    .replace(/« /g, '«\u00a0')
    .replace(/ (?=[»?!])/g, '\u00a0');
}

/** Trait de plume sous une signature: le même pour une même main, d'un papier à l'autre. */
export function flourish(hand: string): string {
  let seed = 7;
  for (const c of hand) seed = (seed * 31 + c.charCodeAt(0)) % 9973;
  const wave = (n: number, span: number): number => ((seed >> n) % span) - span / 2;
  const [a, b, c] = [wave(0, 9), wave(3, 11), wave(5, 8)];
  return `<svg class="lpl-papier__paraphe" viewBox="0 0 160 26" aria-hidden="true"><path d="M4 ${String(14 + a)}C40 ${String(4 + b)} 96 ${String(6 + c)} 152 ${String(9 + a / 2)}C120 ${String(12 + b / 2)} 70 ${String(17 + c / 2)} 52 23c14-7 40-10 66-9"/></svg>`;
}

export interface PaperState {
  /** Champ sous le curseur, `null`: aucun (ou le bas du papier). */
  readonly focus: string | null;
  readonly pick: ArchiveView['pick'];
  /** Mot posé sur le choix une fois validé, `null`: pas encore. */
  readonly stamped: string | null;
}

function fieldHtml(field: ArchiveField, paper: PaperView, state: PaperState): string {
  const picked = state.pick?.piece === paper.def.id && state.pick.field === field.id;
  const cls = [
    'lpl-papier__champ',
    field.kind === 'hand' ? 'main' : '',
    state.focus === field.id ? 'vise' : '',
    picked ? 'choisi' : '',
    paper.glow.includes(field.id) ? 'luit' : '',
  ];
  const inner = escapeHtml(field.text) + (field.kind === 'hand' ? flourish(field.value) : '');
  const stamped =
    picked && state.stamped !== null ? ` data-valide="${escapeHtml(state.stamped)}"` : '';
  return `<button type="button" tabindex="-1"${stamped} class="${cls.filter((c) => c !== '').join(' ')}" data-champ="${field.id}">${inner}</button>`;
}

/** Une ligne, ses `{champs}` remplacés; une ligne « titre: valeur » d'un tableau s'aligne. */
function lineHtml(line: string, paper: PaperView, state: PaperState): string {
  const parts = line.split(/(\{[^}]*\})/);
  return parts
    .map((part) => {
      if (!part.startsWith('{')) return escapeHtml(part);
      const field = paper.def.fields.find((f) => f.id === part.slice(1, -1));
      return field === undefined ? '' : fieldHtml(field, paper, state);
    })
    .join('');
}

export function paperHtml(paper: PaperView, state: PaperState): string {
  const { def } = paper;
  const whole = state.pick?.piece === def.id && state.pick.field === null;
  const cls = `lpl-papier lpl-papier--${def.look}${whole ? ' entier' : ''}${def.stamp === null ? '' : ' tamponne'}${paper.glowWhole ? ' luit' : ''}`;
  const stamp =
    def.stamp === null
      ? ''
      : `<span class="lpl-papier__tampon ${def.stamp.ink}">${escapeHtml(def.stamp.text)}</span>`;
  const note = def.note === null ? '' : `<p class="lpl-papier__marge">${escapeHtml(def.note)}</p>`;
  return `<article class="${cls}" data-papier="${def.id}">
    <header><small>${escapeHtml(def.from)}</small><h3>${escapeHtml(def.title)}</h3><time>${escapeHtml(def.date)}</time></header>
    <div class="lpl-papier__texte">${def.lines.map((l) => `<p>${lineHtml(l, paper, state)}</p>`).join('')}</div>
    ${stamp}${note}
  </article>`;
}
