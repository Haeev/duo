/**
 * Prototype gris de l'audience: les deux postes côte à côte, sans réseau ni 3D. À gauche la barre
 * (Q et D, E pour agir), à droite le dossier (flèches, Entrée pour agir). `#robot`: deux robots.
 * `?graine=3` choisit la manche, `?calme` pose une question à la fois. Servi par `pnpm dev` à
 * `/src/interface/audience/demo/a-deux.html`.
 */
import gabarit from '../../../../donnees/_gabarits/audience.jsonc?raw';
import { barreView, dossierView } from '../../../simulation/audience/lecture';
import {
  createHearing,
  parseHearing,
  stepHearing,
  type PostInput,
} from '../../../simulation/audience/moteur';
import { CALM, PRESSED, ROOM } from '../../../simulation/audience/reglages';
import { SIM_DT } from '../../../simulation/noyau/constantes';
import { barreRobot, dossierRobot, ORDINARY, quiet } from './robots';

const query = new URLSearchParams(location.search);
const seed = Number(query.get('graine') ?? '1');
const robots = location.hash === '#robot';
// Les commentaires du gabarit occupent des lignes entières; ses virgules finales s'enlèvent aussi.
const sheet = parseHearing(
  JSON.parse(gabarit.replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[\]}])/g, '$1')),
);
const hearing = createHearing(sheet, query.has('calme') ? CALM : PRESSED, seed);
const talk = quiet();
let dice = seed;
const barre = barreRobot(ORDINARY, talk);
const dossier = dossierRobot(ORDINARY, talk, sheet, () => {
  dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0;
  return dice / 2 ** 32;
});

const held = new Set<string>();
const pressed = new Set<string>();
addEventListener('keydown', (event) => {
  if (!event.repeat) pressed.add(event.code);
  held.add(event.code);
  if (event.code.startsWith('Arrow')) event.preventDefault();
});
addEventListener('keyup', (event) => held.delete(event.code));

const axis = (from: ReadonlySet<string>, less: string, more: string): -1 | 0 | 1 =>
  from.has(less) === from.has(more) ? 0 : from.has(less) ? -1 : 1;

/** Un élément posé dans un poste; tout est redessiné à chaque image, c'est un essai. */
function put(parent: HTMLElement, kind: string, text: string, x?: number): HTMLElement {
  const node = document.createElement('div');
  node.className = kind;
  node.textContent = text;
  if (x !== undefined) node.style.left = `${String(6 + (88 * x) / ROOM.width)}%`;
  parent.append(node);
  return node;
}
function line(parent: HTMLElement, tag: string, text: string, kind = ''): void {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = kind;
  parent.append(node);
}
function half(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (node === null) throw new Error(`moitié absente: ${id}`);
  node.replaceChildren();
  return node;
}

function drawBarre(): void {
  const root = half('barre');
  const view = barreView(hearing);
  put(root, 'titre', `LA BARRE : ${sheet.title}`);
  if (robots) put(root, 'dit', talk.said.barre && `Dit à l'autre : « ${talk.said.barre} »`);
  put(root, 'sol', '');
  for (const [i, seat] of view.seats.entries()) {
    const here = view.spot?.kind === 'seat' && view.spot.seat === i ? 'ici' : '';
    const node = put(root, `bloc siege ${seat.pose} ${here}`, '', ROOM.seats[i]);
    line(node, 'b', seat.name);
    line(node, 'span', seat.gesture);
    const text = seat.speech?.text ?? seat.ask;
    if (text === null) continue;
    const bubble = put(root, 'bulle', '');
    bubble.style[i === 0 ? 'left' : 'right'] = '16px';
    const quote = seat.speech?.quote ?? null;
    if (quote !== null) line(bubble, 'q', quote);
    line(bubble, 'span', text);
  }
  const here = view.spot?.kind === 'wicket' ? 'ici' : '';
  put(
    root,
    `bloc ${view.wicket === null ? 'vide' : ''} ${here}`,
    view.wicket?.name ?? 'guichet',
    ROOM.wicket,
  );
  put(root, 'corps', '', view.body.x);
  if (view.held !== null) {
    const hand = put(root, 'main', '');
    line(hand, 'b', view.held.name);
    line(hand, 'p', view.held.line, 'doigt');
  }
  put(root, 'aide', 'Q, D : marcher. E : prendre, tendre, meubler.');
}

function drawDossier(): void {
  const root = half('dossier');
  const view = dossierView(hearing);
  put(root, 'titre', 'LE DOSSIER, derrière la cloison');
  if (robots) put(root, 'dit', talk.said.dossier && `Dit à l'autre : « ${talk.said.dossier} »`);
  put(root, 'sol', '');
  for (const [i, x] of ROOM.seats.entries()) {
    const seen = view.note?.seat === i;
    const back = put(
      root,
      `bloc ${seen ? 'ici' : 'vide'}`,
      `dos de ${sheet.seats[i]?.name ?? ''}`,
      x,
    );
    back.style.width = '70px';
    // Son voisin de gauche est un papier posé bas: il passe au-dessus.
    if (i === 0) back.style.marginTop = '-74px';
    if (!seen) continue;
    const bubble = put(root, 'bulle', view.note.text || '(feuille blanche)');
    bubble.style[i === 0 ? 'left' : 'right'] = '16px';
  }
  for (const [i, paper] of view.papers.entries()) {
    const here = view.spot?.kind === 'paper' && view.spot.paper === i ? 'ici' : '';
    const node = put(root, `bloc ${paper.here ? '' : 'vide'} ${here}`, paper.name, ROOM.papers[i]);
    node.style.width = '70px';
    // En quinconce: six titres ne tiennent pas de front.
    node.style.marginTop = i % 2 === 0 ? '0' : '-74px';
  }
  put(
    root,
    `bloc ${view.wicket === null ? 'vide' : ''} ${view.spot?.kind === 'wicket' ? 'ici' : ''}`,
    view.wicket ?? 'guichet',
    ROOM.wicket,
  ).style.width = '70px';
  put(root, 'corps', '', view.body.x);
  if (view.held !== null) {
    const hand = put(root, 'main', '');
    line(hand, 'b', view.held.name);
    for (const [i, text] of view.held.lines.entries())
      line(hand, 'p', text, i === view.held.line ? 'doigt' : '');
  }
  put(root, 'aide', 'Flèches : marcher, choisir la ligne. Entrée : prendre, poser, passer.');
}

function step(): void {
  const inputs: Record<'barre' | 'dossier', PostInput> = robots
    ? {
        barre: barre.decide(barreView(hearing), SIM_DT),
        dossier: dossier.decide(dossierView(hearing), SIM_DT),
      }
    : {
        barre: { move: axis(held, 'KeyA', 'KeyD'), act: pressed.has('KeyE'), line: 0 },
        dossier: {
          move: axis(held, 'ArrowLeft', 'ArrowRight'),
          act: pressed.has('Enter'),
          line: axis(pressed, 'ArrowUp', 'ArrowDown'),
        },
      };
  pressed.clear();
  stepHearing(hearing, inputs, SIM_DT);
}

let last = performance.now();
let late = 0;
function frame(now: number): void {
  late = Math.min(0.25, late + (now - last) / 1000);
  last = now;
  for (; late >= SIM_DT; late -= SIM_DT) step();
  drawBarre();
  drawDossier();
  if (hearing.done)
    put(
      half('dossier'),
      'titre',
      `Fin : ${String(hearing.closed.filter((c) => c.won).length)} sur ${String(hearing.closed.length)}`,
    );
  else requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
