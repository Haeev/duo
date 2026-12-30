/**
 * Prototype gris de S1: deux fenêtres comme deux machines. La page sans rien calcule la partie;
 * `?role=invite` n'envoie que ses touches et ne reçoit que sa vue (`BroadcastChannel`: deux fenêtres
 * du même navigateur, côte à côte, aucune cachée). `?son=B` choisit le réglage B.
 */
import { viewOf, type CableView } from '../../../simulation/cable/lecture';
import {
  createCable,
  stepCable,
  timeOf,
  type CableInput,
  type CableScene,
  type Seat,
} from '../../../simulation/cable/moteur';
import { SOUND_SETTINGS, type SoundSetting } from '../../../simulation/cable/reglages';
import { SIM_DT } from '../../../simulation/noyau/constantes';
import { createScreen, type CableScreen } from '../ecran';
import { NOBODY, readMessage, together, type Message } from '../messages';
import { createSound, type CableSound } from '../sons';
import { KEYS, keyNames, listenHands } from '../touches';

/** Sans nouvelle de l'autre fenêtre pendant ce temps (ms), ses mains lâchent. */
const LOST = 2500;
const BEAT = 1000 / 30;

function find<T extends HTMLElement>(id: string, type: new () => T): T {
  const node = document.getElementById(id);
  if (!(node instanceof type)) throw new Error(`zone absente: ${id}`);
  return node;
}

const query = new URLSearchParams(location.search);
const seat: Seat = query.get('role') === 'invite' ? 1 : 0;
const wire = new BroadcastChannel('prototype-cable');
const hands = listenHands(window, seat);
const send = (message: Message): void => {
  wire.postMessage(message);
};

const welcome = find('accueil', HTMLElement);
const start = find('commencer', HTMLButtonElement);
const status = find('attente', HTMLElement);
const observer = find('observateur', HTMLElement);
const root = find('ecran', HTMLElement);

let sound: CableSound | null = null;
let ready = false;
let last: CableView | null = null;
const clock = (): number => performance.now() / 1000;

function show(screen: CableScreen, view: CableView): void {
  welcome.hidden = true;
  // L'image d'abord, le son ensuite.
  screen.show(view, clock());
  sound?.play(view);
  if (view.over && last?.over !== true) sound?.stop();
  last = view;
}

/** Pour l'observateur, touche O une fois la scène finie: ce qui se mesure, sans les textes. */
function report(scene: CableScene): string {
  const { log } = scene;
  const s = (value: number): string => `${value.toFixed(1).replace('.', ',')} s`;
  return [
    `Réglage ${scene.sound}, fin : ${scene.end === 'tire' ? 'ils ont tiré' : 'ils ont lâché'}`,
    `Durée : ${s(timeOf(scene))}`,
    `Du frémissement à la première prise : ${log.firstTake === null ? 'jamais prise' : s(log.firstTake)}`,
    `Poignée tenue : ${s(log.heldFor[0])} et ${s(log.heldFor[1])}`,
    `L’un tient et l’autre écoute : ${s(log.linkedFor)}`,
    `Lâchers : ${String(log.releases)}, échanges : ${String(log.swaps)}, appuis trop écartés : ${String(log.latePulls)}`,
  ].join('\n');
}

function setting(): SoundSetting {
  const checked = document.querySelector<HTMLInputElement>('input[name=son]:checked')?.value;
  return SOUND_SETTINGS.find((one) => one === checked) ?? 'A';
}

function startHost(screen: CableScreen): void {
  let guest: readonly [CableInput, CableInput] = NOBODY;
  let guestReady = false;
  let heard = 0;
  let scene: CableScene | null = null;
  wire.onmessage = ({ data }: MessageEvent<unknown>): void => {
    const message = readMessage(data);
    if (message?.kind !== 'touches') return;
    heard = performance.now();
    guestReady = message.ready;
    // Un appui bref vaut jusqu'au pas suivant, même si deux messages arrivent entre deux pas.
    const kept = guest;
    const keep = (which: Seat): CableInput => {
      const now = message.inputs[which];
      return { ...now, pull: now.pull || kept[which].pull };
    };
    guest = [keep(0), keep(1)];
  };
  addEventListener('keydown', (event) => {
    if (event.code !== 'KeyO' || !scene?.end) return;
    observer.hidden = false;
    observer.textContent = report(scene);
  });
  let before = performance.now();
  let late = 0;
  // Un minuteur et non les images: l'hôte continue quand l'autre fenêtre a le clavier.
  setInterval(() => {
    const now = performance.now();
    const elapsed = (now - before) / 1000;
    before = now;
    if (now - heard > LOST) {
      guest = NOBODY;
      guestReady = false;
    }
    if (scene === null) {
      if (ready) status.textContent = guestReady ? '' : 'En attente de l’autre fenêtre.';
      if (ready && guestReady) scene = createCable(setting());
      return;
    }
    late = Math.min(0.5, late + elapsed);
    for (; late >= SIM_DT; late -= SIM_DT) {
      const mine = hands.read();
      stepCable(scene, [together(mine[0], guest[0]), together(mine[1], guest[1])]);
      guest = [
        { ...guest[0], pull: false },
        { ...guest[1], pull: false },
      ];
    }
    send({ kind: 'vue', view: viewOf(scene, 1) });
    show(screen, viewOf(scene, 0));
  }, BEAT);
}

function startGuest(screen: CableScreen): void {
  wire.onmessage = ({ data }: MessageEvent<unknown>): void => {
    const message = readMessage(data);
    if (message?.kind === 'vue') show(screen, message.view);
  };
  setInterval(() => {
    send({ kind: 'touches', ready, inputs: hands.read() });
    if (ready && last === null) status.textContent = 'En attente de l’autre fenêtre.';
  }, BEAT);
}

const name = await keyNames();
const keys = KEYS[seat];
const chosen = query.get('son') === 'B' ? 'B' : 'A';
for (const radio of document.querySelectorAll<HTMLInputElement>('input[name=son]'))
  radio.checked = radio.value === chosen;
find('son', HTMLElement).hidden = seat === 1;
const open = find('ouvrir', HTMLButtonElement);
open.hidden = seat === 1;
open.onclick = (): void => {
  window.open('?role=invite', 'invite', 'popup,width=900,height=800');
};
find('touches', HTMLElement).textContent =
  `Marcher : ${name(keys.left)} et ${name(keys.right)}. Agir : maintiens ${name(keys.hold)}, ou le clic gauche.`;
start.onclick = (): void => {
  ready = true;
  start.disabled = true;
  sound = createSound(new AudioContext());
};
const screen = createScreen(root, { hold: name(keys.hold), pull: name(keys.pull) });
if (seat === 0) startHost(screen);
else startGuest(screen);
