/**
 * Prototype gris du conseil: deux fenêtres comme deux machines, sans 3D. `?role=hote` calcule la
 * partie; `?role=invite` n'envoie que ses touches et ne reçoit que sa vue (`BroadcastChannel`, donc
 * deux fenêtres du même navigateur). ZQSD: marcher; E: prendre, poser, souffler. Gauche et droite:
 * changer de cornet; haut et bas: changer de phrase, ou lever et baisser le pouce; Entrée:
 * confirmer; F: faire signe. `&variante=une|deux|apartes|paire`, `&graine=3`, `#robot`.
 */
import gabarit from '../../../../donnees/_gabarits/audience.jsonc?raw';
import { dice } from '../../../simulation/audience/hasard';
import { viewOf, type CouncilView } from '../../../simulation/audience/lecture';
import {
  createCouncil,
  parseCouncil,
  STILL,
  stepCouncil,
  type CouncilInput,
} from '../../../simulation/audience/moteur';
import { ROOM, VARIANTS } from '../../../simulation/audience/reglages';
import { SIM_DT } from '../../../simulation/noyau/constantes';
import { createRobot, ORDINARY, quiet } from './robots';

const query = new URLSearchParams(location.search);
const seed = Number(query.get('graine') ?? '1');
const host = query.get('role') !== 'invite';
const variant = VARIANTS.find((one) => one === query.get('variante')) ?? 'une';
const wire = new BroadcastChannel('audience');
type Message =
  | { readonly kind: 'vue'; readonly view: CouncilView }
  | { readonly kind: 'touches'; readonly input: CouncilInput }
  | { readonly kind: 'fin'; readonly lines: readonly string[] };

const sheet = parseCouncil(
  JSON.parse(gabarit.replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[\]}])/g, '$1')),
);

const held = new Set<string>();
const pressed = new Set<string>();
addEventListener('keydown', (event) => {
  if (!event.repeat) pressed.add(event.code);
  held.add(event.code);
  if (event.code.startsWith('Arrow')) event.preventDefault();
});
addEventListener('keyup', (event) => held.delete(event.code));
addEventListener('blur', () => {
  held.clear();
});

const axis = (from: ReadonlySet<string>, less: string, more: string): -1 | 0 | 1 =>
  from.has(less) === from.has(more) ? 0 : from.has(less) ? -1 : 1;
function keys(): CouncilInput {
  const input: CouncilInput = {
    mx: axis(held, 'KeyA', 'KeyD'),
    my: axis(held, 'KeyW', 'KeyS'),
    act: pressed.has('KeyE'),
    turn: axis(pressed, 'ArrowLeft', 'ArrowRight'),
    pick: axis(pressed, 'ArrowUp', 'ArrowDown'),
    confirm: pressed.has('Enter'),
    call: pressed.has('KeyF'),
  };
  pressed.clear();
  return input;
}

function area(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (node === null) throw new Error(`zone absente: ${id}`);
  node.replaceChildren();
  return node;
}
function put(parent: HTMLElement, kind: string, text: string): HTMLElement {
  const node = document.createElement('div');
  node.className = kind;
  node.textContent = text;
  parent.append(node);
  return node;
}
function box(parent: HTMLElement, title: string, text = ''): HTMLElement {
  const node = put(parent, 'boite', '');
  const head = document.createElement('b');
  head.textContent = title;
  node.append(head, text);
  return node;
}
const name = (seat: number): string => sheet.seats[seat]?.name ?? '';

function drawRoom(view: CouncilView): void {
  const root = area('salle');
  const at = (node: HTMLElement, to: { readonly x: number; readonly y: number }): void => {
    node.style.left = `${String(6 + (88 * to.x) / ROOM.width)}%`;
    node.style.top = `${String(6 + (86 * to.y) / ROOM.height)}%`;
  };
  for (const [i, seat] of ROOM.seats.entries()) {
    const asks = view.loud.some((q) => q.seat === i) ? 'demande' : '';
    const tuned = view.horn !== null && view.dial === i ? 'cornet' : '';
    at(put(root, `siege ${asks} ${tuned}`, name(i)), seat);
  }
  at(put(root, 'meuble', 'pupitre'), ROOM.desk);
  at(put(root, 'meuble', 'table à papiers'), ROOM.table);
  at(put(root, 'meuble', 'banc de la galerie'), ROOM.bench);
  for (const p of [0, 1] as const)
    at(put(root, `corps ${p === view.me ? 'moi' : ''}`, ''), view.bodies[p]);
}

const TASKS: Readonly<Record<CouncilView['phase'], readonly [string, string]>> = {
  ouverture: [
    'Un cornet souffle. Lequel ? Tourne la molette, puis Entrée.',
    'Va souffler dans un cornet (E), et dis si l’autre l’a trouvé.',
  ],
  questions: [
    'Écoute le cornet, dis ce qu’il veut, choisis la phrase.',
    'Lis la feuille, dis ce qu’elle cherche, apporte.',
  ],
  echange: ['Quitte le pupitre, prends les papiers à la table (E).', 'Va au pupitre (E).'],
  libre: ['Minute libre : reprends ce qui manque.', 'Minute libre : reprends ce qui manque.'],
  vote: [
    'Pour ou contre ? Haut : pour. Bas : contre.',
    'Pour ou contre ? Haut : pour. Bas : contre.',
  ],
  fin: ['Fini.', 'Fini.'],
};

function drawPost(view: CouncilView, said: string): void {
  const root = area('poste');
  box(
    root,
    view.atDesk ? 'TU ES AU PUPITRE' : 'TU ES DANS LA SALLE',
    TASKS[view.phase][view.atDesk ? 0 : 1],
  );
  if (view.opening.mustBlow !== null && view.phase === 'ouverture')
    box(root, 'Cette fois', name(view.opening.mustBlow));
  if (view.speech !== null) box(root, `${name(view.speech.seat)} répond`, view.speech.text);
  for (const q of view.loud) {
    box(root, `${name(q.seat)}, tout haut`, q.text);
    if (q.reply !== null) box(root, `${name(q.seat)} t’avait répondu`, q.reply);
  }
  if (view.horn !== null) box(root, `Au cornet : ${name(view.dial)}`, view.horn);
  if (view.note !== null) box(root, `Sur la feuille : ${name(view.note.seat)}`, view.note.text);
  for (const half of view.lines) {
    const node = box(root, `À dire à ${name(half.seat)}${half.ready ? ' : PRÊT' : ''}`);
    for (const c of half.choices) put(node, `choix ${c.rank === half.choice ? 'ici' : ''}`, c.text);
  }
  if (view.offered.length > 0) {
    const node = box(root, 'Devant toi');
    for (const c of view.offered) put(node, `choix ${c.here ? 'ici' : ''}`, c.text);
  }
  if (view.held !== null) box(root, `En main : ${view.held.text}`, view.held.read);
  for (const half of [...view.lines, ...view.things])
    if (half.ready && !half.otherReady)
      box(root, 'Ta moitié est prête', 'L’autre cherche encore. F : lui faire signe.');
    else if (!half.ready && half.otherReady)
      box(root, 'L’autre est prêt', `Pour ${name(half.seat)}.`);
  if (view.calledByOther) box(root, 'L’autre te fait signe');
  if (view.phase === 'vote') {
    const { mine } = view.vote;
    box(
      root,
      `Prudence appelle : ${name(view.vote.seat)}`,
      mine === null ? 'Ton pouce ?' : mine ? 'Pouce levé.' : 'Pouce baissé.',
    );
  }
  if (said !== '') box(root, 'Dit à l’autre (robot)', said);
}

function ending(lines: readonly string[]): void {
  const root = area('poste');
  for (const line of lines) put(root, 'boite', line);
}

function startHost(): void {
  const council = createCouncil(sheet, variant, seed);
  const talk = quiet();
  const random = dice(seed);
  const robots =
    location.hash === '#robot'
      ? ([
          createRobot(ORDINARY, 'entraide', talk, random),
          createRobot(ORDINARY, 'entraide', talk, random),
        ] as const)
      : null;
  let guest = STILL;
  wire.onmessage = ({ data }: MessageEvent<Message>): void => {
    if (data.kind !== 'touches') return;
    // Un appui vaut jusqu'au pas suivant, même si deux messages arrivent entre deux pas.
    const { input } = data;
    guest = {
      mx: input.mx,
      my: input.my,
      act: guest.act || input.act,
      confirm: guest.confirm || input.confirm,
      call: guest.call || input.call,
      turn: input.turn === 0 ? guest.turn : input.turn,
      pick: input.pick === 0 ? guest.pick : input.pick,
    };
  };
  let last = performance.now();
  let late = 0;
  // Un minuteur et non les images: l'hôte continue quand sa fenêtre passe derrière l'autre.
  const timer = setInterval(() => {
    const now = performance.now();
    late = Math.min(0.5, late + (now - last) / 1000);
    last = now;
    for (; late >= SIM_DT; late -= SIM_DT) {
      const mine = viewOf(council, 0);
      const theirs = viewOf(council, 1);
      stepCouncil(
        council,
        robots === null
          ? [keys(), guest]
          : [robots[0].decide(mine, SIM_DT), robots[1].decide(theirs, SIM_DT)],
        SIM_DT,
      );
      guest = { ...STILL, mx: guest.mx, my: guest.my };
    }
    const view = viewOf(council, 0);
    drawRoom(view);
    drawPost(view, talk.last[0]);
    wire.postMessage({ kind: 'vue', view: viewOf(council, 1) } satisfies Message);
    if (council.phase !== 'fin') return;
    clearInterval(timer);
    const lines = [
      `Fini en ${String(Math.round(council.time))} s.`,
      ...council.sheet.questions.map((q) => {
        const a = council.answers[q.id];
        return `Question ${q.id} : phrase ${a?.line === true ? 'juste' : 'manquée'}, chose ${a?.thing === true ? 'juste' : 'manquée'}${(a?.tries ?? 0) > 1 ? ', reprise' : ''}.`;
      }),
      ...council.vote.results.map((r, i) => `${name(i)} : ${r.yes ? 'pour' : 'contre'}.`),
      ...([0, 1] as const).map(
        (p) =>
          `Joueur ${String(p + 1)} : ${String(council.vote.results.filter((r) => r.guesses[p] === r.yes).length)} voix devinées sur 7, attente la plus longue une fois prêt : ${String(Math.round(council.blockedMax[p]))} s.`,
      ),
    ];
    ending(lines);
    wire.postMessage({ kind: 'fin', lines } satisfies Message);
  }, 33);
}

function startGuest(): void {
  wire.onmessage = ({ data }: MessageEvent<Message>): void => {
    if (data.kind === 'fin') ending(data.lines);
    if (data.kind !== 'vue') return;
    drawRoom(data.view);
    drawPost(data.view, '');
    wire.postMessage({ kind: 'touches', input: keys() } satisfies Message);
  };
}

if (host) startHost();
else startGuest();
