/**
 * Interface des quilles (conception, paragraphes 4, 9 et 10): en haut le tronc, la boule et le
 * score, le niveau à bulle du lanceur; à droite du lanceur la jauge à quatre bandes (couleur et
 * motif) et l'effet; en bas les touches du rôle, libellées selon le clavier réel. Dans le monde
 * (calque SVG projeté sur le sol): la flèche de visée au pied du lanceur et, chez le guetteur, la
 * trace pointillée de la boule. Bandeaux, points qui montent, répliques, carte de fin.
 *
 * Les touches passent par les actions du manifeste (`isDown` du SDK), jamais par le clavier en
 * direct: gauche et droite visent, tourner la caméra donne l'effet, la touche d'action dose et
 * lance, avancer et reculer choisissent la quille annoncée, retour quitte. Le bouton gauche de la
 * souris tenu dose comme la touche d'action; un clic sur une quille l'annonce.
 */
import type { GameAction } from '../../actions';
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { assistFactor } from '../../simulation/aide';
import type { Intent } from '../../simulation/noyau/entrees';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { laneToWorld } from '../../simulation/quilles/index';
import { gameKey, pinPlace, recordOf, tillOf } from '../../simulation/quilles/lecture';
import { createRoll, rollBall, type Roll } from '../../simulation/quilles/modele';
import { SKITTLES } from '../../simulation/quilles/reglages';
import type { SkittlesTable } from '../../simulation/quilles/table';
import { formatEuros } from '../../simulation/sac/argent';
import { watchKeys } from '../clavier-perdu';
import type { ProjectToScreen } from '../hud';
import { fillText, SKITTLES_TEXTS as T } from './textes';
import './quilles.css';

/** Ce que l'interface lit des entrées: les actions du manifeste et le pointeur (SDK). */
export interface SkittlesInput {
  isDown(action: GameAction): boolean;
  keysOf(action: GameAction): readonly string[];
  readonly pointer: { readonly x: number; readonly y: number; readonly left: boolean };
}

export interface SkittlesOverlayOptions {
  readonly layer: HTMLElement;
  readonly content: Content;
  readonly world: () => ReadonlyWorld | null;
  readonly local: () => PlayerIndex | null;
  readonly table: SkittlesTable;
  readonly input: SkittlesInput | null;
  readonly send: (intent: Intent) => void;
  readonly keyLabel: (code: string) => string;
  readonly projectToScreen?: ProjectToScreen;
  /**
   * Un écran s'est ouvert au-dessus de la partie (menu du jeu, carnet): il a les touches et la
   * souris. Une boule en cours de dosage est reposée, jamais lancée. Absent: jamais.
   */
  readonly blocked?: () => boolean;
  /**
   * L'écran vient de paraître: action et clic visent encore ce qu'il y avait avant, ils ne valident
   * rien. Quitter reste possible. Absent: jamais.
   */
  readonly fresh?: () => boolean;
  readonly onCue?: (cue: string) => void;
  /** Où la page reçoit ses touches et apprend qu'elle perd le focus. Absent: les actions seules. */
  readonly keyTarget?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

export interface SkittlesOverlay {
  frame(dt: number): void;
  /** La partie (ou l'invitation, ou la carte de fin) prend le clavier. */
  capturing(): boolean;
  onEvent(event: GameEvent): void;
  dispose(): void;
}

/** Actions lues, et leur état à l'image précédente (fronts d'appui). */
const WATCHED: readonly GameAction[] = [
  'left',
  'right',
  'up',
  'down',
  'act',
  'camera-left',
  'camera-right',
  'back',
  'click',
];

const SVG = 'http://www.w3.org/2000/svg';
/** Durées d'affichage (s). */
const BANNER_S = 1.8;
const POINTS_S = 1.4;
const LINE_S = 5;
const NOTICE_S = 6;
/** « Lancer annulé » se lit en deux secondes: ensuite, il laisse la place à ce qui attend derrière. */
const DROPPED_S = 2;
/** Garde de la carte de fin (s): Espace tapé pour lancer ne relance pas une partie. */
const CARD_GUARD_S = 0.3;
/** Hauteur (px, taille d'interface comprise) sous laquelle la jauge se tasse, et sa part gardée. */
const LOW_WINDOW = 500;
const LOW_SHARE = 0.64;
/** Hauteur de la jauge (px) et rayon de clic autour d'une quille (px). */
const GAUGE_H = 180;
const PIN_CLICK_PX = 26;
/** Un clic si tôt après le retour du clavier est celui qui l'a ramené (images). */
const BACK_CLICK_FRAMES = 2;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  parent?.append(node);
  return node;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
  parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  parent?.append(node);
  return node;
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

export function createSkittlesOverlay(options: SkittlesOverlayOptions): SkittlesOverlay {
  const { table, send, keyLabel } = options;
  const root = el('div', 'lpl-quilles', options.layer);
  root.hidden = true;
  // Calque du monde: hors du zoom de l'interface, en pixels de la fenêtre.
  const world = svgEl('svg', { class: 'lpl-quilles-monde' });
  root.append(world);
  const trace = svgEl('path', { class: 'lpl-quilles-trace' }, world);
  const arrow = svgEl('path', { class: 'lpl-quilles-fleche' }, world);
  const arrowHead = svgEl('path', { class: 'lpl-quilles-fleche-pointe' }, world);

  const top = el('div', 'lpl-quilles-haut', root);
  const till = el('div', 'lpl-quilles-tronc', top);
  const head = el('div', 'lpl-quilles-score', top);
  const level = el('div', 'lpl-quilles-niveau', top);
  const levelSvg = svgEl('svg', {
    viewBox: '-60 -16 120 32',
    width: '120',
    height: '32',
    'aria-hidden': 'true',
  });
  level.append(levelSvg);
  svgEl(
    'rect',
    { x: '-56', y: '-10', width: '112', height: '20', rx: '10', class: 'tube' },
    levelSvg,
  );
  for (const x of [-36, -12, 12, 36])
    svgEl('line', { x1: String(x), x2: String(x), y1: '-10', y2: '10', class: 'cran' }, levelSvg);
  const bubble = svgEl('circle', { cx: '0', cy: '0', r: '8', class: 'bulle' }, levelSvg);
  const levelText = el('span', 'lpl-quilles-niveau-texte', level);

  const notice = el('div', 'lpl-quilles-consigne', root);
  const line = el('div', 'lpl-quilles-replique', root);
  const banner = el('div', 'lpl-quilles-bandeau', root);
  const points = el('div', 'lpl-quilles-points', root);

  // Jauge verticale: quatre bandes, couleur et motif (gris uni, jaune pointillé, vert uni, rouge hachuré).
  const gauge = el('div', 'lpl-quilles-jauge', root);
  const gaugeSvg = svgEl('svg', {
    viewBox: `0 0 46 ${String(GAUGE_H + 20)}`,
    width: '46',
    height: String(GAUGE_H + 20),
    preserveAspectRatio: 'none',
  });
  gauge.append(gaugeSvg);
  const defs = svgEl('defs', {}, gaugeSvg);
  const hatch = svgEl(
    'pattern',
    {
      id: 'lpl-quilles-hachure',
      width: '6',
      height: '6',
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    },
    defs,
  );
  svgEl('rect', { width: '6', height: '6', fill: '#c5443d' }, hatch);
  svgEl(
    'line',
    { x1: '0', y1: '0', x2: '0', y2: '6', stroke: '#f3ede0', 'stroke-width': '2.5' },
    hatch,
  );
  const dots = svgEl(
    'pattern',
    { id: 'lpl-quilles-points', width: '6', height: '6', patternUnits: 'userSpaceOnUse' },
    defs,
  );
  svgEl('rect', { width: '6', height: '6', fill: '#e7c14a' }, dots);
  svgEl('circle', { cx: '3', cy: '3', r: '1.1', fill: '#8a6d12' }, dots);
  const bandRects: SVGRectElement[] = [];
  const bandLabels: HTMLSpanElement[] = [];
  const labels = el('div', 'lpl-quilles-jauge-mots', gauge);
  for (const cls of ['mou', 'doux', 'franc', 'saute']) {
    bandRects.push(svgEl('rect', { x: '8', width: '22', class: `bande ${cls}` }, gaugeSvg));
    bandLabels.push(el('span', cls, labels));
  }
  svgEl(
    'rect',
    { x: '8', y: '10', width: '22', height: String(GAUGE_H), class: 'cadre' },
    gaugeSvg,
  );
  const needle = svgEl(
    'path',
    { d: 'M2 0 L10 -6 L10 6 Z M36 0 L28 -6 L28 6 Z', class: 'aiguille' },
    gaugeSvg,
  );
  const spinBox = el('div', 'lpl-quilles-effet', gauge);

  const keys = el('div', 'lpl-quilles-touches', root);
  const card = el('div', 'lpl-quilles-carte', root);
  const invite = el('div', 'lpl-quilles-invitation', root);

  const previous = new Map<GameAction, boolean>();
  let aimValue = 0;
  let spin = 0;
  let holding = false;
  let held = 0;
  /** Il faut relâcher la touche d'action avant de doser (l'appui qui a lancé la partie). */
  let armed = false;
  /** Écran au-dessus à l'image précédente: l'appui qui vient de le refermer n'est pas pour la partie. */
  let wasBlocked = false;
  let sentAim = { aimTenths: 0, spin: 0, gauge: null as number | null };
  let sendLeft = 0;
  let bannerLeft = 0;
  let pointsLeft = 0;
  let noticeLeft = 0;
  let noticeText = '';
  /** Consigne qui attend la fin de l'avis en cours. */
  let nextNotice = '';
  /** La dernière annonce dite: recouverte par « Lancer annulé », elle revient après. */
  let announcedText = '';
  let cardAge = 0;
  let cardOpen = false;
  /** Le clic en cours a servi à annoncer une quille: il ne dose pas. */
  let clickUsed = false;
  /** Images depuis le retour du clavier: une machine lente en met peu entre le retour et son clic. */
  let backFor = Infinity;
  /** Invitation refusée (retour): la bulle se tait jusqu'à la prochaine. */
  let inviteDismissed = false;
  /** Points et bandeau d'une boule, montrés quand ses quilles tombent (secondes d'images). */
  let pending: { event: Extract<GameEvent, { type: 'skittles_rolled' }>; delay: number } | null =
    null;
  let objectiveShown = false;
  let lastRole: string | null = null;
  const traceRoll: { roll: Roll | null } = { roll: null };

  function L(action: GameAction): string {
    const code = options.input?.keysOf(action)[0];
    return code === undefined ? '?' : keyLabel(code);
  }

  /** L'écran ou la carte de fin vient de paraître: un appui déjà en route ne doit rien y valider. */
  function tooSoon(): boolean {
    return options.fresh?.() === true || (cardOpen && cardAge < CARD_GUARD_S);
  }

  /** L'autre joueur, si la partie attend son écran. */
  function awaitedMate(): PlayerIndex | null {
    const awaited = table.waiting();
    return awaited === options.local() ? null : awaited;
  }

  function pressed(action: GameAction): boolean {
    const down = options.input?.isDown(action) ?? false;
    const was = previous.get(action) ?? false;
    return down && !was && !((action === 'act' || action === 'click') && tooSoon());
  }

  function project(x: number, y: number, h: number): { x: number; y: number } | null {
    const at = options.projectToScreen?.(x, y, h) ?? null;
    return at === null ? null : { x: at.x, y: at.y };
  }

  function gaugeForce(seconds: number, rise: number): number {
    const phase = seconds % (rise * 2);
    return phase < rise ? phase / rise : 2 - phase / rise;
  }

  /** Il reste une boule à lancer: après la dernière, il n'y a plus rien à annoncer. */
  function moreBalls(): boolean {
    return table.ball() < (table.game?.balls ?? 0);
  }

  function cycleAnnounce(step: number): void {
    const game = table.game;
    if (game === null || !moreBalls()) return;
    const choices: (string | null)[] = [null, ...game.scoring.announceable];
    const current = game.pins.layout[table.announced()]?.id ?? null;
    const index = Math.max(0, choices.indexOf(current));
    const next = choices[(index + step + choices.length) % choices.length] ?? null;
    table.setLocalAnnounce(next);
    send({ type: 'skittles_announce', pin: next });
    tellAnnounce(next);
  }

  /** Clic sur une quille annonçable: la quille la plus proche du pointeur à l'écran. */
  function clickAnnounce(): boolean {
    const game = table.game;
    const pointer = options.input?.pointer;
    if (game === null || pointer === undefined || !moreBalls()) return false;
    let best: string | null = null;
    let bestD = PIN_CLICK_PX;
    for (const pin of game.pins.layout) {
      if (!game.scoring.announceable.includes(pin.id)) continue;
      const w = laneToWorld(game, pin.u, pin.v);
      const at = project(w.x, w.y, game.pins.height / 2);
      if (at === null) continue;
      const d = Math.hypot(at.x - pointer.x, at.y - pointer.y);
      if (d < bestD) {
        bestD = d;
        best = pin.id;
      }
    }
    if (best === null) return false;
    const same = game.pins.layout[table.announced()]?.id === best;
    const next = same ? null : best;
    table.setLocalAnnounce(next);
    send({ type: 'skittles_announce', pin: next });
    tellAnnounce(next);
    return true;
  }

  function drawKeys(role: string | null): void {
    let html = '';
    const k = (labels: string[], text: string): string =>
      `<span>${labels.map((l) => `<kbd>${l}</kbd>`).join('')} ${text}</span>`;
    if (cardOpen) html = '';
    // En attendant l'écran de l'autre, rien ne se joue: on ne peut que patienter ou partir.
    else if (role !== null && awaitedMate() !== null) html = k([L('back')], T.keys.quit);
    else if (role === 'thrower' || role === 'solo') {
      html =
        k([L('left'), L('right')], T.keys.aim) +
        k([L('camera-left'), L('camera-right')], T.keys.spin) +
        k([L('act')], T.keys.throw) +
        (role === 'solo' && moreBalls() ? k([L('up'), L('down')], T.keys.announce) : '') +
        k([L('back')], T.keys.quit);
    } else if (role === 'watcher')
      html =
        (moreBalls() ? k([L('up'), L('down')], T.keys.announce) : '') + k([L('back')], T.keys.quit);
    if (keys.dataset.html !== html) {
      keys.innerHTML = html;
      keys.dataset.html = html;
    }
  }

  function showNotice(text: string): void {
    noticeText = text;
    noticeLeft = NOTICE_S;
    nextNotice = '';
  }

  /** L'annonce se lit aussi: son fanion attend que la quille soit debout, et la retirer n'en a pas. */
  function tellAnnounce(pin: string | null, show: (text: string) => void = showNotice): void {
    const game = table.game;
    if (game === null) return;
    announcedText =
      pin === null ? T.noAnnounce : fillText(T.announced, { place: pinPlace(game, pin) });
    show(announcedText);
  }

  /** Ce qui peut attendre laisse d'abord lire que le tronc est vide, ou qu'un lancer est perdu. */
  function showAfter(text: string): void {
    if (noticeLeft > 0 && (noticeText === T.emptyTill || noticeText === T.dropped))
      nextNotice = text;
    else showNotice(text);
  }

  function drawWorld(role: string | null, zoom: number): void {
    const game = table.game;
    const model = table.model;
    const thrower = table.thrower();
    const rolling = table.show() !== null && !table.ready();
    if (game === null || model === null || thrower === null || rolling) {
      trace.setAttribute('d', '');
      arrow.setAttribute('d', '');
      arrowHead.setAttribute('d', '');
      return;
    }
    const a = table.aim();
    const facing = {
      u: model.cos[a.aimTenths + model.aimMaxTenths] ?? 1,
      v: model.sin[a.aimTenths + model.aimMaxTenths] ?? 0,
    };
    const p0 = laneToWorld(game, 0.05, 0);
    const p1 = laneToWorld(game, 0.05 + facing.u, facing.v);
    const s0 = project(p0.x, p0.y, 0.06);
    const s1 = project(p1.x, p1.y, 0.06);
    if (s0 !== null && s1 !== null) {
      const x0 = s0.x / zoom;
      const y0 = s0.y / zoom;
      const x1 = s1.x / zoom;
      const y1 = s1.y / zoom;
      arrow.setAttribute(
        'd',
        `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`,
      );
      const dx = x1 - x0;
      const dy = y1 - y0;
      const n = Math.hypot(dx, dy) || 1;
      const ux = dx / n;
      const uy = dy / n;
      const hx = x1 + ux * 10;
      const hy = y1 + uy * 10;
      arrowHead.setAttribute(
        'd',
        `M${hx.toFixed(1)} ${hy.toFixed(1)}L${(x1 - uy * 7).toFixed(1)} ${(y1 + ux * 7).toFixed(1)}L${(x1 + uy * 7).toFixed(1)} ${(y1 - ux * 7).toFixed(1)}Z`,
      );
    }
    // La trace: le guetteur seul; seul, le premier mètre et demi avec la planche du dimanche.
    const started = table.started;
    const sunday = started?.help === true;
    const showTrace = role === 'watcher' || (role === 'solo' && sunday);
    if (!showTrace || started === null) {
      trace.setAttribute('d', '');
      return;
    }
    traceRoll.roll ??= createRoll(model);
    const force = table.gauge() ?? SKITTLES.trace.restForce;
    const roll = rollBall(
      model,
      { aimTenths: a.aimTenths, spin: a.spin, forceMilli: Math.round(force * 1000) },
      started.slope,
      sunday ? game.help.slopeFactor : 1,
      traceRoll.roll,
    );
    const limit = role === 'solo' ? game.help.traceMeters : Number.POSITIVE_INFINITY;
    let d = '';
    let walked = 0;
    let lastU = 0;
    let lastV = 0;
    for (let k = 0; k <= roll.steps; k++) {
      const u = roll.path[k * 2] ?? 0;
      const v = roll.path[k * 2 + 1] ?? 0;
      walked += Math.hypot(u - lastU, v - lastV);
      if (walked > limit) break;
      if (k > 0 && walked < SKITTLES.trace.dotMeters && k !== roll.steps) continue;
      walked = k === 0 ? 0 : walked;
      const p = laneToWorld(game, u, v);
      const s = project(p.x, p.y, 0.06);
      if (s !== null)
        d += `${d === '' ? 'M' : 'L'}${(s.x / zoom).toFixed(1)} ${(s.y / zoom).toFixed(1)}`;
      lastU = u;
      lastV = v;
      if (k > 0) walked = 0;
    }
    trace.setAttribute('d', d);
  }

  /**
   * La place de la jauge: sa part de hauteur, et le bas à ne pas passer. Mesurer force une mise en
   * page: seulement quand la fenêtre, la taille d'interface ou la consigne change.
   */
  let gaugeKey = '';
  let gaugeFit = { share: 1, floor: Infinity };
  function gaugeRoom(zoom: number): typeof gaugeFit {
    const key = `${String(window.innerWidth)}x${String(window.innerHeight)}|${String(zoom)}|${notice.hidden ? '' : notice.textContent}`;
    if (key === gaugeKey) return gaugeFit;
    gaugeKey = key;
    // Fenêtre basse: tassée en hauteur, mots à leur taille, elle tient entre l'avis et la consigne.
    const share = root.clientHeight > 0 && root.clientHeight < LOW_WINDOW ? LOW_SHARE : 1;
    gaugeSvg.setAttribute('height', String((GAUGE_H + 20) * share));
    gaugeFit = {
      share,
      floor: notice.hidden ? Infinity : notice.offsetTop - gauge.offsetHeight - 8,
    };
    return gaugeFit;
  }

  function drawGauge(
    force: number | null,
    zoom: number,
    w: ReadonlyWorld,
    role: string | null,
  ): void {
    const game = table.game;
    const thrower = table.thrower();
    const show =
      game !== null &&
      thrower !== null &&
      (role === 'thrower' || role === 'solo') &&
      awaitedMate() === null;
    gauge.hidden = !show;
    if (!show) return;
    const { share, floor } = gaugeRoom(zoom);
    const body = w.players[thrower].body;
    const at = project(body.x, body.y, 1.0);
    if (at !== null) {
      // À côté du lanceur, mais jamais sur la consigne du bas: en petite fenêtre, elle remonte.
      const beside = at.y / zoom - GAUGE_H * 0.8;
      gauge.style.transform = `translate(${(at.x / zoom + 70).toFixed(0)}px, ${Math.min(beside, floor).toFixed(0)}px)`;
    }
    const b = SKITTLES.gauge.bands;
    const edges = [0, b.soft, b.gentle, game.ball.jumpAbove, 1];
    bandRects.forEach((rect, i) => {
      const from = edges[i] ?? 0;
      const to = edges[i + 1] ?? 1;
      rect.setAttribute('y', String(10 + GAUGE_H * (1 - to)));
      rect.setAttribute('height', String(GAUGE_H * (to - from)));
    });
    const words = [T.gauge.soft, T.gauge.gentle, T.gauge.firm, T.gauge.jump];
    bandLabels.forEach((span, i) => {
      setText(span, words[i] ?? '');
      const from = edges[i] ?? 0;
      const to = edges[i + 1] ?? 1;
      span.style.top = `${((10 + GAUGE_H * (1 - (from + to) / 2)) * share - 8).toFixed(0)}px`;
      const active = force !== null && force >= from && (force < to || i === 3);
      span.classList.toggle('actif', active);
    });
    needle.setAttribute(
      'transform',
      `translate(0 ${(10 + GAUGE_H * (1 - (force ?? 0))).toFixed(1)})`,
    );
    needle.classList.toggle('repos', force === null);
    const chevrons = Math.abs(spin);
    const side = spin < 0 ? '‹' : '›';
    setText(spinBox, `${T.spin} ${chevrons === 0 ? '·' : side.repeat(chevrons)}`);
  }

  function drawHead(w: ReadonlyWorld, role: string | null): void {
    const game = table.game;
    const started = table.started;
    if (game === null || started === null) return;
    const pair = started.players[1] !== null;
    const record = recordOf(w, game, pair ? 'pair' : 'solo');
    const parts = [
      fillText(T.head.ball, { n: Math.min(game.balls, table.ball() + 1), total: game.balls }),
      fillText(T.head.points, { n: table.total() }),
      fillText(T.head.record, { n: recordOf(w, game, 'pair').score }),
    ];
    if (!pair) parts.push(fillText(T.head.solo, { n: record.score }));
    // Espace insécable devant le point: à la ligne, il reste au bout de la première.
    setText(head, parts.join('\u00a0· '));
    setText(
      till,
      started.honor
        ? T.honor
        : `${fillText(T.till, { montant: formatEuros(tillOf(w, game)) })} · ${T.stake}`,
    );
    // Le niveau à bulle: chez le lanceur (et seul), jamais chez le guetteur.
    level.hidden = !(role === 'thrower' || role === 'solo');
    const notch = started.slope;
    bubble.setAttribute('cx', String(notch * 12 * (started.help ? 0.5 : 1)));
    const arrowText = notch === 0 ? '0' : `${notch < 0 ? '←' : '→'} ${String(Math.abs(notch))}`;
    setText(levelText, `${T.slope} ${arrowText}${started.help ? ` (${T.sunday})` : ''}`);
  }

  function openCard(
    event: Extract<GameEvent, { type: 'skittles_ended' }>,
    w: ReadonlyWorld | null,
  ): void {
    const game = table.game;
    cardOpen = true;
    cardAge = 0;
    const rows: string[] = [
      `<h2>${T.end.title}</h2>`,
      `<p class="total">${fillText(T.end.total, { n: event.total })}</p>`,
    ];
    if (event.refund) rows.push(`<p>${T.end.refund}</p>`);
    else if (event.honor) rows.push(`<p>${T.honor}</p>`);
    else if (event.prize > 0)
      rows.push(
        `<p class="lot">${fillText(event.players[1] !== null ? T.end.prizeShared : T.end.prize, { montant: formatEuros(event.prize) })}</p>`,
      );
    else rows.push(`<p>${T.end.noPrize}</p>`);
    if (event.record !== null)
      rows.push(`<p class="record">${fillText(T.end.record, { n: event.total })}</p>`);
    else if (game !== null && w !== null) {
      const holder = recordOf(w, game, event.players[1] !== null ? 'pair' : 'solo');
      rows.push(`<p>${fillText(T.end.recordHolder, { n: holder.score, qui: holder.by })}</p>`);
    }
    if (event.reward !== null) rows.push(`<p class="cadeau">${T.end.reward}</p>`);
    if (event.offerHelp)
      rows.push(
        `<p class="aide">${T.end.help}</p><footer><span><kbd>${L('act')}</kbd> ${T.end.helpYes}</span><span><kbd>${L('back')}</kbd> ${T.end.helpNo}</span></footer>`,
      );
    else
      rows.push(
        `<footer><span><kbd>${L('act')}</kbd> ${T.end.again}</span><span><kbd>${L('back')}</kbd> ${T.end.close}</span></footer>`,
      );
    card.innerHTML = rows.join('');
    card.dataset.aide = event.offerHelp ? '1' : '0';
    card.hidden = false;
  }

  function closeCard(): void {
    cardOpen = false;
    card.hidden = true;
    table.dismissEnd();
  }

  /**
   * Les touches (et le bouton) qui dosent et sont vraiment enfoncées. Duo peut vider les actions sans
   * qu'aucune soit levée (carnet de séance, pause, fenêtre quittée): seule une levée lance.
   */
  const pressing = new Set<string>();
  const doseOf = (event: Event): string | null =>
    event instanceof KeyboardEvent
      ? options.input?.keysOf('act').includes(event.code) === true
        ? event.code
        : null
      : 'button' in event && event.button === 0
        ? 'button'
        : null;
  const onPress = (event: Event): void => {
    const key = doseOf(event);
    if (key === null) return;
    // Une touche tenue que le clavier répète après avoir été vidée n'est pas un nouvel appui; un
    // appui neuf d'une touche jamais vue se lever (sa levée s'est perdue), si.
    if (event instanceof KeyboardEvent && event.repeat) {
      if (!holding) armed = false;
    } else if (pressing.has(key)) armed = true;
    // Le clic qui ramène dans la fenêtre, ou qui vise la note du carnet, n'est pas pour la planche.
    if (key === 'button' && (watch?.away() === true || backFor <= BACK_CLICK_FRAMES))
      clickUsed = true;
    pressing.add(key);
  };
  const onLift = (event: Event): void => {
    const key = doseOf(event);
    if (key !== null) pressing.delete(key);
  };
  /** Pause ou clavier parti: la levée ira ailleurs. */
  const loseKeys = (): void => {
    backFor = 0;
    pressing.clear();
    loseThrow();
  };

  /** Le lancer en cours est perdu sans que le joueur l'ait voulu: on le lui dit. */
  function loseThrow(): void {
    if (holding) {
      const covered = noticeLeft > 0 && noticeText === announcedText ? noticeText : nextNotice;
      showNotice(T.dropped);
      nextNotice = covered;
    }
    dropThrow();
  }

  /** Le geste en cours est oublié: il faudra relâcher la touche avant de doser de nouveau. */
  function dropThrow(): void {
    if (holding) table.setGauge(null);
    holding = false;
    held = 0;
    armed = false;
  }

  function handleInput(dt: number, w: ReadonlyWorld, me: PlayerIndex, role: string | null): void {
    const input = options.input;
    if (input === null) return;
    const ended = table.ended();
    // Carte sans partie finie derrière elle: elle se ferme quand même, elle tient le clavier.
    if (cardOpen && ended === null) {
      if (pressed('act') || pressed('back')) closeCard();
      return;
    }
    if (cardOpen && ended !== null) {
      if (pressed('act')) {
        if (card.dataset.aide === '1') send({ type: 'skittles_help', accept: true });
        else send({ type: 'skittles_start', game: ended.game, pair: true });
        closeCard();
        armed = false;
      } else if (pressed('back')) {
        if (card.dataset.aide === '1') send({ type: 'skittles_help', accept: false });
        closeCard();
      }
      return;
    }
    const invited = inviteDismissed ? null : table.invited();
    if (invited !== null && role === null) {
      if (pressed('act')) send({ type: 'skittles_join' });
      else if (pressed('back')) inviteDismissed = true;
      return;
    }
    if (role === null) return;
    if (pressed('back')) {
      send({ type: 'skittles_quit' });
      return;
    }
    if (role === 'watcher' || role === 'solo') {
      if (pressed('up')) cycleAnnounce(1);
      if (pressed('down')) cycleAnnounce(-1);
      // Seul, un clic sur une quille l'annonce; ailleurs, le bouton tenu dose.
      if (pressed('click') && !clickUsed) clickUsed = clickAnnounce() || role === 'watcher';
    }
    if (!input.isDown('click')) clickUsed = false;
    if (role !== 'thrower' && role !== 'solo') return;
    const model = table.model;
    if (model === null) return;
    const turn = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
    aimValue = Math.max(
      -model.aimMaxTenths,
      Math.min(model.aimMaxTenths, aimValue + turn * SKITTLES.aim.degPerSecond * 10 * dt),
    );
    if (pressed('camera-right')) spin = Math.min(model.spinLevels, spin + 1);
    if (pressed('camera-left')) spin = Math.max(-model.spinLevels, spin - 1);
    const holdDown = input.isDown('act') || (input.isDown('click') && !clickUsed);
    if (!holdDown && pressing.size === 0) armed = true;
    else if (tooSoon()) armed = false;
    // Après la dernière boule, on attend la fin de partie de l'hôte: pas de boule en trop à l'écran.
    const canThrow =
      moreBalls() && table.ready() && table.thrower() === me && table.waiting() === null;
    // Le bouton qui vient d'annoncer une quille ne dose pas: lâcher Espace pendant ce clic lance.
    const dosing = [...pressing].some((key) => key !== 'button' || !clickUsed);
    if (holding && !holdDown && dosing) loseThrow();
    if (holdDown && armed && canThrow) {
      holding = true;
      held += dt;
    } else if (holding && !holdDown && canThrow) {
      const rise = SKITTLES.gauge.riseSeconds * assistFactor(w, me);
      const force = gaugeForce(held, rise);
      const t = { aimTenths: Math.round(aimValue), spin, forceMilli: Math.round(force * 1000) };
      send({ type: 'skittles_throw', ...t });
      table.localThrow(t);
      options.onCue?.('quilles-lancer');
      holding = false;
      held = 0;
      armed = false;
    } else if (!holdDown) {
      holding = false;
      held = 0;
    }
    const rise = SKITTLES.gauge.riseSeconds * assistFactor(w, me);
    const force = holding ? gaugeForce(held, rise) : null;
    table.setGauge(force);
    table.setLocalAim(Math.round(aimValue), spin);
    // La visée (et la jauge) part à l'hôte au plus dix fois par seconde, sur changement.
    sendLeft -= dt;
    const gaugeMilli = force === null ? null : Math.round(force * 1000);
    const next = { aimTenths: Math.round(aimValue), spin, gauge: gaugeMilli };
    const changed =
      next.aimTenths !== sentAim.aimTenths ||
      next.spin !== sentAim.spin ||
      next.gauge !== sentAim.gauge;
    if (changed && sendLeft <= 0 && role === 'thrower') {
      send({ type: 'skittles_aim', ...next });
      sentAim = next;
      sendLeft = 1 / SKITTLES.aimPerSecond;
    }
  }

  // Clavier parti (Alt+Tab, carnet de séance): le SDK relâche les touches, ce n'est pas un lancer.
  const watch = options.keyTarget === undefined ? null : watchKeys(options.keyTarget, loseKeys);
  const listeners = [
    ['keydown', onPress],
    ['keyup', onLift],
    ['pointerdown', onPress],
    ['pointerup', onLift],
  ] as const;
  for (const [type, listener] of listeners) options.keyTarget?.addEventListener(type, listener);

  return {
    frame(dt) {
      const w = options.world();
      const me = options.local();
      table.frame(dt);
      cardAge += dt;
      const away = watch?.away() === true;
      backFor = away ? 0 : backFor + 1;
      const role = table.roleOf(me);
      const invited = inviteDismissed ? null : table.invited();
      const visible = w !== null && me !== null && (role !== null || cardOpen || invited !== null);
      root.hidden = !visible;
      const blocked = options.blocked?.() === true;
      if (blocked || wasBlocked) {
        // Il faudra relâcher la touche qui referme l'écran avant de doser de nouveau.
        // Le guetteur voit la jauge par la visée envoyée: sans ce dernier envoi, elle s'y figerait.
        if (holding && role === 'thrower') {
          sentAim = { aimTenths: Math.round(aimValue), spin, gauge: null };
          send({ type: 'skittles_aim', ...sentAim });
        }
        loseThrow();
        wasBlocked = blocked;
      } else {
        // Hors partie, aucun geste ne reste en cours: il partirait seul à la suivante.
        if (role === null) dropThrow();
        if (w !== null && me !== null && dt > 0) handleInput(dt, w, me, role);
      }
      for (const action of WATCHED) previous.set(action, options.input?.isDown(action) ?? false);
      if (!visible) return;
      const zoom = Number(options.layer.style.zoom) || 1;
      if (role !== lastRole) {
        lastRole = role;
        if (role === 'thrower') {
          aimValue = 0;
          spin = 0;
        }
        if (role !== null) {
          const game = table.game;
          const first =
            game !== null &&
            w.progress.memory[gameKey(game.id, SKITTLES.memory.played)] === undefined;
          if (first && !objectiveShown) {
            objectiveShown = true;
            showAfter(T.objective);
          } else if (role === 'thrower')
            showAfter(
              fillText(T.role.thrower, {
                gauche: L('left'),
                droite: L('right'),
                effetG: L('camera-left'),
                effetD: L('camera-right'),
                agir: L('act'),
              }),
            );
          else if (role === 'watcher') showAfter(T.role.watcher);
          else showAfter(T.role.solo);
        }
      }
      // Invitation reçue.
      invite.hidden = invited === null || role !== null;
      if (invited !== null && role === null) {
        const name = w.players[invited.by].name;
        invite.innerHTML = `<p>${fillText(T.invite, { nom: name })}</p><footer><span><kbd>${L('act')}</kbd> ${T.join}</span><span><kbd>${L('back')}</kbd> ${T.decline}</span><span class="reste">${String(Math.ceil(invited.left))} s</span></footer>`;
      }
      // Le haut (tronc, score, niveau) et la jauge: pendant la partie seulement.
      top.hidden = !table.active();
      drawHead(w, role);
      drawGauge(table.gauge(), zoom, w, role);
      drawWorld(role, zoom);
      drawKeys(role);
      if (pending !== null) {
        pending.delay -= dt;
        if (pending.delay <= 0) {
          const event = pending.event;
          pending = null;
          setText(points, `+${String(event.points)}`);
          pointsLeft = POINTS_S;
          const mark = event.special.find((m) => T.banners[m] !== undefined);
          if (mark !== undefined) {
            setText(banner, T.banners[mark] ?? '');
            banner.dataset.marque = mark;
            bannerLeft = BANNER_S;
          }
        }
      }
      bannerLeft = Math.max(0, bannerLeft - dt);
      banner.hidden = bannerLeft <= 0;
      pointsLeft = Math.max(0, pointsLeft - dt);
      points.hidden = pointsLeft <= 0;
      // L'écran de l'autre arrive: cela passe devant la consigne, qui reprend ensuite son temps.
      const awaited = role === null ? null : awaitedMate();
      // Clavier parti: ce qui a été dit attend d'être lu.
      if (awaited === null && !away) noticeLeft = Math.max(0, noticeLeft - dt);
      const read = noticeText === T.dropped ? NOTICE_S - DROPPED_S : 0;
      if (noticeLeft <= read && nextNotice !== '') showNotice(nextNotice);
      setText(
        notice,
        awaited === null ? noticeText : fillText(T.waitScreen, { nom: w.players[awaited].name }),
      );
      notice.hidden = (awaited === null && noticeLeft <= 0) || cardOpen;
      const said = table.line();
      line.hidden = said === null || said.age > LINE_S;
      if (said !== null) {
        const who =
          options.content.places[w.common.place]?.villagers.find((v) => v.id === said.speaker)
            ?.name ?? said.speaker;
        setText(line, `${who}: « ${said.text} »`);
      }
      // Les points montent au-dessus des quilles, avec les quilles qui tombent.
      const game = table.game;
      if (game !== null && !points.hidden) {
        const w0 = laneToWorld(game, (game.pins.layout[0]?.u ?? 4.5) + 0.4, 0);
        const at = project(w0.x, w0.y, 0.6 + (POINTS_S - pointsLeft) * 0.4);
        if (at !== null)
          points.style.transform = `translate(${(at.x / zoom).toFixed(0)}px, ${(at.y / zoom).toFixed(0)}px)`;
      }
    },
    capturing() {
      const role = table.roleOf(options.local());
      return role !== null || cardOpen || (!inviteDismissed && table.invited() !== null);
    },
    onEvent(event) {
      const me = options.local();
      if (event.type === 'skittles_invited') inviteDismissed = false;
      // La fin et le début peuvent arriver sans une image entre les deux. À la pause, les touches
      // se relâchent toutes seules: ce n'est pas un lancer.
      if (event.type === 'skittles_started' || event.type === 'skittles_ended') dropThrow();
      if (event.type === 'session_paused') loseKeys();
      // Une consigne appartient à sa partie.
      if (event.type === 'skittles_started' || event.type === 'skittles_ended') {
        noticeLeft = 0;
        nextNotice = '';
      }
      if (event.type === 'skittles_started') {
        closeCard();
        lastRole = null;
        if (event.honor) showNotice(T.emptyTill);
      } else if (event.type === 'skittles_rolled') {
        // Points et bandeau quand les quilles tombent (après le roulement, à l'écran).
        const show = table.show();
        const model = table.model;
        const delay =
          show !== null && model !== null ? Math.max(0, show.roll.steps * model.dt - show.t) : 0;
        pending = { event, delay };
      } else if (event.type === 'skittles_announced' && event.player !== me) {
        tellAnnounce(event.pin, showAfter);
      } else if (event.type === 'skittles_left' && event.player !== me && me !== null) {
        const w = options.world();
        const text = table.ball() < (table.game?.balls ?? 0) ? T.left : T.leftAtEnd;
        if (w !== null) showNotice(fillText(text, { nom: w.players[event.player].name }));
        // La consigne de qui joue seul ne recouvre pas ce départ.
        lastRole = table.roleOf(me);
      } else if (event.type === 'skittles_ended' && me !== null && event.players.includes(me)) {
        openCard(event, options.world());
      }
    },
    dispose() {
      watch?.dispose();
      for (const [type, listener] of listeners)
        options.keyTarget?.removeEventListener(type, listener);
      root.remove();
    },
  };
}
