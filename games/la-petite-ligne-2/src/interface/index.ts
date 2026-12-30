/**
 * Interface du jeu (lot L7): HTML et CSS par-dessus le canevas 3D. Elle lit l'état par la vue
 * (`GameView`) et envoie des intentions; touches lues par position (`KeyboardEvent.code`),
 * libellés selon le clavier réel (`keyLabel`, du SDK).
 */
import { createAssistSync } from './carnet/memoire';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import type { GameView } from '../session';
import { talkView } from '../simulation/dialogues/conversation';
import type { Intent } from '../simulation/noyau/entrees';
import type { GameEvent } from '../simulation/noyau/evenements';
import { formatEuros } from '../simulation/sac/argent';
import { ORDER_REFUSALS, ORDER_TEXTS } from './commande/textes';
import { shopRefusalText } from './boutique/textes';
import type { NotebookExtras } from './carnet';
import { looseSettings, UI_SCALE_FACTOR, type UiSettings } from './carnet/reglages-ui';
import { COOP_TEXTS } from './basse-cour/textes';
import { SITE_TEXTS } from './chantier/textes';
import { DECO_TEXTS } from './deco/textes';
import type { DecoRenderPort } from './deco/deco';
import { decoHousingFor } from './deco/logement';
import type { GameAction } from '../actions';
import { createDialogue, type BabbleInfo } from './dialogue';
import { createDialogueScreens } from './ecrans-dialogue';
import { isDecisionChoice } from './garde-choix';
import { createStepLines } from './carnet/recits-a-la-demande';
import { eatPrompt } from './manger';
import { notebookCue } from './sons-carnet';
import { createLateScreens, screenLot, type ScreenLot } from './ecrans-tardifs';
import type { EditorPreviewFactory } from './editeur/editeur';
import { EDITOR_SETTINGS } from './editeur/reglages';
import { DECOR_MANIFEST } from '../rendu/lieu/decors-manifeste';
import { defaultPlayerLook } from '../rendu/personnages/apparence';
import { CHARACTER_SETTINGS } from '../rendu/personnages/reglages';
import { createChapterEnd } from './histoire/fin-chapitre';
import { createSceneOverlay } from './histoire/scene';
import { createSceneLine } from './histoire/replique';
import { el, setText, show } from './dom';
import { createHud, type ProjectToScreen } from './hud';
import { createVehicleGauge } from './vehicule';
import { closed, createSpokenZone } from './zone-dite';
import { createKeyReader, type KeysOf } from './touches';
import type { Lot } from './a-la-demande';
import { createGameMenu, type GameMenuPlatform } from './menu-jeu/ecran';
import { handleEscape } from './menu-jeu/echap';
import { createRunHint } from './astuce-course';
import { createMealHint } from './astuce-plat-garde';
import { createDecisionBanner, decisionTitle } from './rappel-decision';
import { createAgendaHud, formatHour } from './annonce';
import { findProp } from '../simulation/noyau/obstacles';
import { aimRefusal, fitScale, formatClock, promptModel } from './modeles';
import { createArchiveScreenOnDemand } from './rapprochements/a-la-demande';
import { createServiceScreenOnDemand } from './service/a-la-demande';
import { tram as tramDoor } from '../simulation/tramway/porte';
import { createTramScreenOnDemand } from './tramway/a-la-demande';
import type { LateNotice, TramNotice } from './tramway/index';
import type { SkittlesInput } from './quilles/index';
import type { SkittlesTable } from '../simulation/quilles/table';
import type { StageSoundPort } from './musique/index';
import { spriteMarkup } from './pictos';
import { UI_TUNING } from './reglages';
import { fill, refusalText, TEXTS } from './textes';
import { passageSays } from '../simulation/lieux/index';
import { parseVehicleAim } from '../simulation/vehicules/cible';
import { hydrateThumbnails, type ObjectViewer } from '../rendu/objets/index';
import { glanceTarget } from '../simulation/quetes/lecture';
import { lookRevealed } from '../simulation/regles/apparence';

import './rapprochements/tableau.css';
import './interface.css';
import './carnet/carnet.css';
import './encre/cadres.css';
import './encre/encre.css';
// Les feuilles des écrans à la demande restent ici: un écran ne paraît jamais sans son habit, et
// l'ordre des règles ne dépend pas du chargement.
import './boutique/boutique.css';
import './atelier/atelier.css';
import './commande/commande.css';
import './rue/rue.css';
import './cuisine/cuisine.css';
import './basse-cour/basse-cour.css';
import './chantier/chantier.css';
import './deco/deco.css';
import './editeur/editeur.css';
import './peche/peche.css';
import './quilles/quilles.css';
import './musique/musique.css';

/** Refus propres à la basse-cour (nom d'une poule): leurs phrases vivent dans son dossier. */
const COOP_REFUSALS: Readonly<Record<string, string>> = COOP_TEXTS.refusals;

/** Refus d'un passage fermé: la phrase `says` du verrou ou de la porte remplace le texte générique. */
const PASSAGE_REASONS: ReadonlySet<string> = new Set(['not-yet', 'door-locked', 'shop-closed']);

export type { BabbleInfo } from './dialogue';
export type { ProjectToScreen } from './hud';
export type { EditorPreview, EditorPreviewFactory } from './editeur/editeur';

export interface InterfaceOptions {
  /** Élément qui reçoit l'interface (par-dessus le canevas). */
  readonly root: HTMLElement;
  readonly view: Pick<GameView, 'content' | 'world' | 'localIndex' | 'aim' | 'onEvent'>;
  readonly send: (intent: Intent) => void;
  /** Lacet affiché de la caméra (radians, convention de `entrees/commandes.ts`). */
  readonly cameraYaw: () => number;
  /** Projection monde vers écran (px CSS), fournie par le rendu; absente: bulle au-dessus de la barre. */
  readonly projectToScreen?: ProjectToScreen;
  /** Libellé d'une touche selon le clavier réel (`duo.input.keyLabel`). Défaut: AZERTY. */
  readonly keyLabel?: (code: string) => string;
  /** Touches d'une action du manifeste (`duo.input.keysOf`): pêche, musique, draisine. Absent: manifeste livré. */
  readonly keysOf?: KeysOf;
  /** Animations réduites (`duo.ui.reducedMotion`); le réglage de l'ordinateur compte aussi. */
  readonly reducedMotion?: boolean;
  /**
   * Avis déjà vus (course, mode déco) gardés sur cette machine. `null`: rien n'est gardé (essais,
   * pages de démonstration); le jeu donne toujours le sien.
   */
  readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** Branchements des onglets du carnet (sources de lecture, réglages, éditeur de personnage). */
  readonly notebook?: NotebookExtras;
  /** Babil: une syllabe à jouer (lot L9). */
  readonly onBabble?: (info: BabbleInfo) => void;
  /** Aperçu 3D de l'éditeur de personnage (`createCharacterPreview` du rendu). */
  readonly characterPreview?: EditorPreviewFactory;
  /** Couleurs des profils (hôte, invité): pièces de départ proches de sa couleur. */
  readonly playerColors?: readonly [string, string];
  /**
   * Au début de la séance, ouvre l'éditeur chez un joueur dont l'apparence est révélée mais jamais
   * composée (remplaçant d'une partie reprise). Avant la révélation, rien ne s'ouvre: l'éditeur
   * vient d'une réplique de dialogue (`opens`). Défaut: oui.
   */
  readonly editorAtStart?: boolean;
  /**
   * L'image est au noir (`voile.ts`): seul le menu d'Échap répond et avance, le reste est caché et
   * n'écoute plus.
   */
  readonly veiled?: () => boolean;
  /** Écoute du clavier (`window` par défaut). */
  readonly keyTarget?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  /**
   * Boutons du menu du jeu (`duo.platform`). À donner seulement quand la plateforme offre le menu
   * (`platform.available`): sans lui, `escape()` ne fait rien et Échap reste la pause de Duo.
   */
  readonly gameMenu?: GameMenuPlatform;
  /**
   * Son d'interface sans événement de la simulation (`cues` de `audio/donnees/evenements.json`):
   * ouvrir et fermer le carnet, une marque de la cuisine, un plat posé.
   */
  readonly onCue?: (cue: string) => void;
  /**
   * Visionneuse des objets 3D (`rendu/objets`): les vignettes provisoires du sac, de la barre et
   * de la boutique sont remplacées par l'image rendue du modèle. Absente: vignettes provisoires.
   */
  readonly objectViewer?: ObjectViewer;
  /**
   * Musique jouée: le son de l'air (`createGameStage` de `audio/musique`) et l'heure de session
   * commune aux deux machines. Absent: l'air se joue en silence. L'aide réglable du joueur se lit
   * dans l'état (`assistFactor` de `simulation/aide/`).
   */
  readonly stage?: {
    readonly sound: StageSoundPort;
    readonly sessionNow: () => number;
  };
  /**
   * Quilles: la partie vue de cette machine (partagée avec le rendu) et les actions du manifeste
   * (`duo.input`), lues par l'écran des quilles. Absentes: pas d'écran des quilles.
   */
  readonly skittles?: { readonly table: SkittlesTable; readonly input: SkittlesInput | null };
  /**
   * Mode déco: le rendu 3D (caméra au-dessus de la pièce, fantôme, grille, rayon sous la souris)
   * et les touches des actions du manifeste (`duo.input.keysOf`). Absent: le mode s'ouvre sans 3D.
   */
  readonly deco?: {
    readonly render: DecoRenderPort | null;
    readonly keysOf?: (action: GameAction) => readonly string[];
  };
  /** Le lot des écrans d'activité (essais d'un chargement lent ou raté). Défaut: celui du jeu. */
  readonly screenLot?: Lot<ScreenLot>;
}

export interface GameInterface {
  /** Une image: `dt` en secondes depuis la précédente. */
  frame(dt: number): void;
  /** Avis en haut à droite (reprise de partie, partie enregistrée). */
  notice(text: string): void;
  /** Un appui n'a rien fait: la bulle cligne. */
  blink(): void;
  /**
   * Un écran de l'interface prend le clavier (dialogue, carnet, rangement): la boucle ne doit
   * alors envoyer ni déplacement ni touche d'action à la simulation.
   */
  capturing(): boolean;
  /**
   * Échap, donnée par `duo.input.onEscape`: ferme l'écran ouvert, sinon ouvre ou referme le menu
   * du jeu. Rend faux s'il n'y a pas de menu (plateforme ancienne): Échap n'est alors pas au jeu.
   */
  escape(): boolean;
  dispose(): void;
}

/** Libellés AZERTY quand le SDK n'en donne pas (page de démonstration, tests). */
const AZERTY: Readonly<Record<string, string>> = {
  Space: 'Espace',
  Enter: 'Entrée',
  Backspace: 'Retour',
  Tab: 'Tab',
  KeyQ: 'A',
  KeyW: 'Z',
  KeyA: 'Q',
  KeyZ: 'W',
  ShiftLeft: 'Maj',
  PageUp: 'Page préc.',
  PageDown: 'Page suiv.',
};

export function azertyLabel(code: string): string {
  return AZERTY[code] ?? code.replace(/^Key|^Digit/, '');
}

export function createInterface(options: InterfaceOptions): GameInterface {
  const { root, view, send } = options;
  const keyLabel = options.keyLabel ?? azertyLabel;
  const keysOf = options.keysOf;
  const pad = createKeyReader(keysOf, keyLabel);
  const media =
    typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = (): boolean =>
    options.reducedMotion === true || media?.matches === true || settingsUi().reducedMotion;
  const settings = options.notebook?.settings ?? looseSettings();
  const settingsUi = (): UiSettings => settings.ui();

  const layer = document.createElement('div');
  layer.className = 'lpl-ui';
  layer.innerHTML = spriteMarkup();
  root.append(layer);
  // Vignettes 3D: chaque grille redessinée (sac, barre, boutique) est complétée dès qu'elle paraît.
  const viewer = options.objectViewer;
  const thumbs =
    viewer === undefined || typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => {
          hydrateThumbnails(layer, viewer);
        });
  thumbs?.observe(layer, { childList: true, subtree: true });

  let now = 0;
  /** Horloge du menu d'Échap: elle court même au noir. */
  let menuNow = now;
  const hud = createHud(layer, view.content, keyLabel, options.projectToScreen);
  // Étapes franchies par l'autre joueur: une ligne chacune.
  const stepLines = createStepLines(view.content, {
    now: () => now,
    notebookKey: () => pad.label('notebook'),
  });
  const decisionBanner = createDecisionBanner(layer, view.content);
  // Indicateur de rythme de la draisine, pour qui est à bord.
  const vehicleGauge = createVehicleGauge(
    layer,
    view.content,
    keyLabel,
    () => view.world()?.common.place ?? null,
    () => {
      send({ type: 'race_toggle' });
    },
    keysOf,
  );
  // Fêtes et veillées annoncées: avis la veille au soir et à l'ouverture, ligne du coup d'œil.
  const agenda = createAgendaHud(layer, view.content);
  let glanceUntil = -1;
  const runHint = createRunHint(view.content, options.storage);
  const mealHint = createMealHint(options.storage);
  let mealHintShown = false;
  // Répliques qui ouvrent un écran (`opens` des données): la table des écrans ouvrables.
  const dialogueScreens = createDialogueScreens(
    {
      'character-editor': {
        open: () => {
          const world = view.world();
          const me = view.localIndex();
          if (world === null || me === null) return false;
          editor.open('create', world, me);
          return true;
        },
        isOpen: () => editor.isOpen(),
        missed: () => editor.missed(),
      },
    },
    () => {
      const world = view.world();
      const me = view.localIndex();
      return world === null || me === null ? null : talkView(view.content, world, me);
    },
    send,
  );
  const dialogue = createDialogue(
    layer,
    view.content,
    (intent) => {
      dialogueScreens.send(intent);
    },
    keyLabel,
    reduced,
    options.onBabble ?? (() => undefined),
    UI_TUNING.openGuardMs,
    () => {
      const me = view.localIndex();
      return me === null ? '' : nameOf(me === 0 ? 1 : 0);
    },
    keysOf,
  );
  // Carnet et écrans d'activité: leur code arrive après la première image (`ecrans-tardifs.ts`).
  const late = createLateScreens({
    lot: options.screenLot ?? screenLot,
    layer,
    now: () => now,
    world: view.world,
    local,
    pad,
    openGuardMs: UI_TUNING.openGuardMs,
    onTrouble: (kind, name) => {
      hud.notice(now, 'info', fill(TEXTS.notices.screen[kind], { quoi: name }));
    },
  });
  // Le premier du groupe: c'est la touche la plus probable au début d'une partie.
  const { notebook: notebookName, store: storeName } = TEXTS.notices.screen.names;
  const notebook = late.notebook({ notebook: notebookName, store: storeName }, (lot) =>
    lot.createNotebook(
      layer,
      view.content,
      send,
      keyLabel,
      UI_TUNING.openGuardMs,
      {
        // Suite suivie: l'état partagé fait foi, « Suivre » part en intention (le coup d'œil la lit).
        follow: {
          get: () => {
            const me = view.localIndex();
            return me === null ? null : (view.world()?.common.story?.tracked[me] ?? null);
          },
          set: (quest) => {
            send({ type: 'quest_track', quest });
          },
        },
        // Onglet Tenues: « Changer de tenue » ouvre l'éditeur comme le miroir.
        openEditor: () => {
          const world = view.world();
          const me = view.localIndex();
          // Pas de tenue à changer tant que le personnage n'a pas de visage (silhouette).
          if (world === null || me === null || !lookRevealed(world, me)) return;
          notebook.close();
          editor.open('mirror', world, me);
        },
        ...options.notebook,
        settings,
      },
      keysOf,
    ),
  );
  /** Le carnet se voit (attendu, il a déjà les touches mais rien à montrer). */
  const notebookShown = (): boolean => notebook.opened() !== 'closed';
  const giveUpText = el('span');
  const awaitedSign = el('div', { class: 'lpl-attente', 'aria-hidden': 'true' }, [
    el('b', { text: TEXTS.notices.screen.waiting }),
    giveUpText,
  ]);
  awaitedSign.hidden = true;
  const awaitedSaid = createSpokenZone('attente-dite');
  layer.append(awaitedSign, awaitedSaid.node);
  const shop = late.counter({
    name: TEXTS.notices.screen.names.shop,
    create: (lot) =>
      lot.createShopScreen(
        layer,
        view.content,
        send,
        keyLabel,
        UI_TUNING.openGuardMs,
        reduced,
        options.characterPreview,
        keysOf,
      ),
    opening: ['shop_opened'],
    early: () => undefined,
  });
  const workshop = late.counter({
    name: TEXTS.notices.screen.names.workshop,
    create: (lot) =>
      lot.createWorkshopScreen(
        layer,
        view.content,
        send,
        keyLabel,
        UI_TUNING.openGuardMs,
        reduced,
        keysOf,
      ),
    opening: ['workshop_opened'],
    early: () => undefined,
  });
  // Commande de la semaine: écran ouvert par « Livrer la commande » (événement `order_opened`).
  const orderScreen = late.counter({
    name: TEXTS.notices.screen.names.order,
    create: (lot) =>
      lot.createOrderScreen(layer, view.content, send, keyLabel, UI_TUNING.openGuardMs, keysOf),
    opening: ['order_opened'],
    // « Livrer tout ».
    engages: ['KeyT'],
    early: () => undefined,
  });
  // Chantier d'une pièce du logement (touche d'action devant son ardoise).
  const worksite = late.counter({
    name: TEXTS.notices.screen.names.worksite,
    create: (lot) =>
      lot.createWorksiteScreen(
        layer,
        view.content,
        send,
        keyLabel,
        UI_TUNING.openGuardMs,
        (player) => nameOf(player),
        keysOf,
      ),
    opening: ['worksite_opened'],
    early: () => false,
  });
  // Briques de la rue: carte de lecture, vitrine, compte à rebours de l'attente.
  const street = late.counter({
    name: TEXTS.notices.screen.names.street,
    create: (lot) =>
      lot.createStreetScreen(
        layer,
        view.content,
        send,
        keyLabel,
        UI_TUNING.openGuardMs,
        (player) => nameOf(player),
        keysOf,
      ),
    opening: ['read_opened', 'browse_opened'],
    announces: ['listened', 'fed', 'wait_ended', 'wish_noted'],
    early: () => null,
    onLate: streetSays,
  });
  // Tramway: panneau d'arrêt, bandeau du voyageur (lot chargé à la demande).
  const tram = createTramScreenOnDemand({
    root: layer,
    content: view.content,
    keyLabel,
    ...(keysOf === undefined ? {} : { keysOf }),
    openGuardMs: UI_TUNING.openGuardMs,
    nameOf: (player) => nameOf(player),
    world: view.world,
  });
  layer.dataset.motion = reduced() ? 'reduced' : 'full';
  const playerColors = options.playerColors ?? EDITOR_SETTINGS.fallbackAccents;
  const editor = late.editor(
    TEXTS.notices.screen.names.editor,
    (lot) =>
      lot.createCharacterEditor(layer, {
        data: view.content,
        send,
        keyLabel,
        reduced,
        ...(options.characterPreview === undefined ? {} : { preview: options.characterPreview }),
        starter: (player, gender) =>
          defaultPlayerLook(
            player,
            gender,
            view.content.settings.start.shapes,
            playerColors[player],
            view.content.catalogue,
          ),
        defaultGender: (player) => CHARACTER_SETTINGS.defaultGenders[player],
      }),
    () => {
      dialogue.unlock();
    },
  );
  let editorShown = options.editorAtStart === false;
  let editorExpected = false;
  // Mode déco (touche B dans le logement): la vraie pièce au rendu du jeu, vue d'au-dessus.
  const deco = late.deco(TEXTS.notices.screen.names.deco, (lot) =>
    lot.createDecoMode({
      layer,
      content: view.content,
      world: view.world,
      localIndex: view.localIndex,
      send,
      keyLabel,
      render: options.deco?.render ?? null,
      modelHeight: (model) => DECOR_MANIFEST.models[model]?.size.h ?? null,
      ...(options.deco?.keysOf === undefined ? {} : { keysOf: options.deco.keysOf }),
      storage: options.storage,
    }),
  );

  function local(): PlayerIndex | null {
    return view.localIndex();
  }

  function tramSays(notice: TramNotice | LateNotice | null): void {
    if (notice !== null) hud.queueNotice('train', notice.text, 0, notice.key);
  }
  function streetSays(notice: string | null): void {
    if (notice !== null) hud.notice(now, 'info', notice);
  }

  function nameOf(player: PlayerIndex): string {
    return view.world()?.players[player].name ?? '';
  }

  /** Nom d'une pièce de logement du lieu courant (avis de chantier). */
  function roomName(room: string, housing?: string): string {
    const place = view.content.places[view.world()?.common.place ?? ''];
    for (const def of Object.values(place?.housings ?? {})) {
      if (housing !== undefined && def.id !== housing) continue;
      const found = def.rooms.find((r) => r.id === room);
      if (found !== undefined) return found.name;
    }
    return room;
  }

  /** Repère du coup d'œil: l'étape ouverte de la suite suivie, dans le lieu où l'on joue. */
  function questMarker(
    world: ReadonlyWorld,
    me: PlayerIndex,
  ): { x: number; y: number; label: string } | null {
    const target = glanceTarget(world, view.content, me);
    return target === null
      ? null
      : { x: target.target.x, y: target.target.y, label: target.objective };
  }

  /** La cible, avec la bulle du tram devant une portière (ligne, destination, prix). */
  function aimShown(world: ReadonlyWorld, me: PlayerIndex): ReturnType<GameView['aim']> {
    const aim = view.aim(me);
    const verb = aim === null ? null : tram.verb(aim.id, aim.refusal, world, me);
    return aim === null || verb === null ? aim : { ...aim, verb };
  }

  /** Ce que dit la fiche d'une ligne ou d'un arrêt fermés; `null`: le texte générique. */
  function tramRefusal(reason: string, target: string | null): string | null {
    const world = view.world();
    const network = view.content.time.trams[world?.common.place ?? ''];
    if (network === undefined || target === null) return null;
    const asleep =
      world === null
        ? null
        : tramDoor.now()?.shelterAsleep({ content: view.content, world }, target);
    if (reason === 'tram-asleep' && asleep !== null && asleep !== undefined)
      return fill(TEXTS.prompt.tramAsleep, { heure: formatHour(asleep) });
    if (reason === 'tram-stop-closed') return network.stops[target]?.closed ?? null;
    if (reason === 'tram-nowhere') {
      // Ce que dit l'arrêt où elle irait: c'est lui qui est fermé.
      const line = Object.values(network.lines).find((l) => target.startsWith(`tram-${l.id}-`));
      const last = line?.services[0]?.calls.at(-1)?.stop;
      return last === undefined ? null : (network.stops[last]?.closed ?? null);
    }
    if (reason === 'tram-line-closed')
      // La cible nomme la ligne et l'arrêt (`rameAimId`).
      return (
        Object.values(network.lines).find((line) => target.startsWith(`tram-${line.id}-`))
          ?.closed ?? null
      );
    return null;
  }

  /** Texte d'un refus; devant un verrou ou une porte fermée, la phrase des données d'abord. */
  function refusalLine(reason: string, target: string | null): string {
    const world = view.world();
    if (target !== null && world !== null && PASSAGE_REASONS.has(reason)) {
      const says = passageSays({ content: view.content, world }, target);
      if (says !== null) return says;
    }
    return (
      tramRefusal(reason, target) ??
      ORDER_REFUSALS[reason] ??
      shopRefusalText(reason) ??
      COOP_REFUSALS[reason] ??
      // Le même texte que la bulle: une prise déjà faite dit celui de sa fiche (`takenText`).
      (world === null || target === null
        ? refusalText(reason)
        : aimRefusal(view.content, world, target, reason))
    );
  }

  function onEvent(event: GameEvent): void {
    kitchen.onEvent(event);
    stage.onEvent(event);
    coop.onEvent(event);
    chapterEnd.onEvent(event, now);
    const me = local();
    if (me === null) return;
    sceneOverlay.onEvent(event, me, now);
    const other: PlayerIndex = me === 0 ? 1 : 0;
    shop.onEvent(event, me, now);
    workshop.onEvent(event, me, now);
    orderScreen.onEvent(event, me, now);
    const shownInSite = worksite.onEvent(event, me, now);
    const shownInDeco = deco.onEvent(event, me);
    const shownInNotebook = notebook.onEvent(event, me);
    const vehicleNotice = vehicleGauge.onEvent(event, me, now);
    if (vehicleNotice !== null) hud.notice(now, 'train', vehicleNotice);
    streetSays(street.onEvent(event, me, now));
    tramSays(tram.onEvent(event, me, now));
    switch (event.type) {
      case 'refused':
        if (event.player === me) dialogue.unlock();
        if (event.player === me && event.reason === 'late') hud.blink(now);
        else if (
          event.player === me &&
          !shop.isOpen() &&
          !workshop.isOpen() &&
          !orderScreen.isOpen() &&
          !archives.isOpen() &&
          !shownInNotebook &&
          !shownInSite &&
          !shownInDeco
        )
          hud.refusal(now, refusalLine(event.reason, event.target));
        if (event.player === me && event.reason === 'quest-meal' && !mealHintShown) {
          // Noté « vu » quand il paraît; trop vieux, il ne dirait plus de quel plat il parle.
          const at = now;
          hud.queueNotice(
            'sac',
            () => {
              if (!mealHintShown && now - at > UI_TUNING.stepLine.staleMs) return '';
              mealHintShown ||= mealHint.first();
              return mealHintShown
                ? fill(TEXTS.notices.mealHint, { touche: pad.label('notebook') })
                : '';
            },
            0,
            'plat-garde',
          );
        }
        // Un train est attendu: la fiche du véhicule dit pourquoi il ne part pas.
        if (event.player === me && event.reason === 'train-due' && event.target !== null) {
          const world = view.world();
          const vehicle = parseVehicleAim(event.target)?.vehicle;
          const sheet =
            world === null || vehicle === undefined
              ? undefined
              : view.content.places[world.common.place]?.vehicles[vehicle];
          if (sheet !== undefined) hud.notice(now, 'train', sheet.lines.trainDue);
        }
        break;
      case 'pockets_full':
        if (event.player === me) hud.notice(now, 'sac', TEXTS.notices.pocketsFull);
        break;
      case 'money_changed':
        if (event.who === me)
          hud.money(now, `${event.delta > 0 ? '+' : ''}${formatEuros(event.delta)}`);
        else if (event.who === 'chest')
          hud.notice(
            now,
            'coffre',
            fill(TEXTS.notices.chestIn, { montant: formatEuros(view.world()?.common.chest ?? 0) }),
          );
        break;
      case 'train_waiting':
        if (!event.loaded[other])
          hud.notice(now, 'train', fill(TEXTS.notices.otherLoading, { nom: nameOf(other) }));
        break;
      case 'train_boarded':
        if (event.player === other)
          hud.notice(
            now,
            'train',
            fill(event.to === null ? TEXTS.notices.otherLeftTrain : TEXTS.notices.otherAtTrain, {
              nom: nameOf(other),
            }),
          );
        break;
      case 'sleep_waiting':
        hud.notice(
          now,
          'lit',
          fill(event.player === me ? TEXTS.notices.youSleepWait : TEXTS.notices.otherSleeping, {
            nom: nameOf(other),
          }),
        );
        break;
      case 'alarm_set': {
        const world = view.world();
        const here = world?.common.place ?? '';
        const map = view.content.places[here];
        const state = world?.places[here];
        const bed = map && state ? findProp(map, state, event.target) : null;
        const says = view.content.props[bed?.type ?? '']?.bricks.find(
          (b) => b.brick === 'alarm',
        )?.says;
        if (says !== undefined)
          hud.notice(
            now,
            'lit',
            fill(says[event.answer], {
              nom: nameOf(event.player),
              heure: formatClock(event.minutes),
            }),
          );
        break;
      }
      case 'item_given':
        if (event.to === me)
          hud.gift(
            nameOf(event.from),
            view.content.items[event.item]?.name ?? event.item,
            event.count,
          );
        break;
      case 'tool_blunt':
        if (event.player === me) hud.notice(now, 'info', TEXTS.notices.toolBlunt);
        break;
      case 'store_opened':
        if (event.player === me) notebook.openStore(event.target, now);
        break;
      case 'decision_changed':
        // Celui qui vient de choisir seul lit la suite dans son dialogue: l'annonce est pour l'autre.
        if (event.state !== 'waiting' || event.player === other) {
          const text = fill(TEXTS.notices.decision[event.state], {
            nom: nameOf(other),
            decision: decisionTitle(view.content, event.decision),
          });
          if (event.state === 'waiting')
            hud.notice(now, 'info', text, `decision:${event.decision}`);
          else hud.queueNotice('info', text, 0, `decision:${event.decision}`);
        }
        break;
      case 'reward_given': {
        // Une pièce de tenue n'entre que dans la garde-robe de qui la reçoit (`by`): à lui seul l'annonce.
        if (event.kind === 'piece' && event.by !== me) break;
        const c = view.content;
        const name =
          event.kind === 'recipe'
            ? c.recipes[event.id]?.name
            : event.kind === 'plan'
              ? c.plans[event.id]?.name
              : c.pieces[event.id]?.name;
        hud.queueNotice('info', fill(TEXTS.notices.reward[event.kind], { nom: name ?? event.id }));
        break;
      }
      case 'order_renewed':
        hud.notice(now, 'info', ORDER_TEXTS.notice);
        break;
      case 'quest_step_done':
        stepLines.onEvent(event);
        break;
      case 'mirror_opened': {
        const world = view.world();
        if (event.player === me && world !== null && lookRevealed(world, me))
          editor.open('mirror', world, me);
        break;
      }
      // Chantier: ce que fait l'autre se lit aussi hors de l'écran de chantier.
      case 'room_supplied':
        if (!shownInSite && event.player === other)
          hud.notice(
            now,
            'info',
            fill(SITE_TEXTS.notices.supplied, {
              nom: nameOf(other),
              quoi: `${view.content.items[event.item]?.name ?? event.item} x ${String(event.count)}`,
              piece: roomName(event.room),
            }),
          );
        break;
      case 'room_progress':
        if (!shownInSite || event.done) {
          const text = fill(event.done ? SITE_TEXTS.notices.finished : SITE_TEXTS.notices.stage, {
            piece: roomName(event.room, event.housing),
          });
          if (event.done) hud.queueNotice('info', text);
          else hud.notice(now, 'info', text);
        }
        break;
      case 'trophy_granted':
        hud.queueNotice(
          'sac',
          fill(DECO_TEXTS.trophy, {
            meuble: view.content.props[event.prop]?.name ?? event.prop,
          }),
        );
        break;
      case 'furniture_stowed':
        // En mode déco, la liste de l'inventaire le dit elle-même.
        if (event.player === me && !shownInNotebook && !deco.isOpen())
          hud.notice(
            now,
            'sac',
            fill(DECO_TEXTS.stowed, {
              meuble: view.content.props[event.prop]?.name ?? event.prop,
            }),
          );
        break;
      // Les autres événements ne touchent pas l'interface: les changements de palier
      // (`need_tier`) se lisent dans l'état, le médaillon paraît; le babil part de l'écriture.
      // La pêche a son médaillon (`peche/`), qui lit ses événements lui-même.
      case 'fish_away':
      case 'fish_cast':
      case 'fish_caught':
      case 'fish_hooked':
      case 'fish_lost':
      case 'fish_net_missed':
      case 'ate':
      case 'cook_cancelled':
      case 'cook_part_done':
      case 'cook_started':
      case 'cook_step_done':
      case 'dish_cooked':
      case 'kitchen_opened':
      case 'recipe_learned':
      case 'bag_changed':
      case 'brick_used':
      case 'shop_bought':
      case 'shop_piece_bought':
      case 'shop_opened':
      case 'shop_sold':
      case 'day_started':
      case 'gesture_done':
      case 'gesture_started':
      case 'item_gained':
      case 'meal_shared':
      case 'need_tier':
      case 'quest_done':
      case 'quest_opened':
      case 'scene_beat':
      case 'scene_ended':
      case 'scene_gesture':
      case 'scene_started':
      case 'chapter_ended':
      case 'talk_ended':
      case 'talk_page':
      case 'talk_started':
      case 'tool_repaired':
      case 'train_arrived':
      case 'train_departed':
      case 'unstuck':
      case 'session_paused':
      case 'work_hit':
      case 'harvested':
      case 'plot_changed':
      case 'crop_reaped':
      case 'tool_upgraded':
      case 'villager_arrived':
      case 'villager_door':
      case 'lock_opened':
      case 'lock_closed':
      case 'door_passed':
      case 'villager_gift':
      case 'villager_greeted':
      case 'villager_left':
      case 'villager_reacted':
      case 'calendar_ended':
      case 'clock_struck':
      case 'calendar_started':
      case 'crossing_bell':
      case 'collection_completed':
      case 'collection_found':
      case 'collection_record':
      case 'insect_fled':
      case 'net_swung':
      case 'outlook_ready':
      case 'photo_taken':
      case 'rain_watered':
      case 'weather_changed':
      case 'worksite_opened':
      case 'deco_changed':
      case 'comfort_changed':
      case 'vehicle_out':
      case 'vehicle_in':
      case 'vehicle_seat':
      case 'vehicle_stroke':
      case 'vehicle_started':
      case 'vehicle_stopped':
      case 'vehicle_turned':
      case 'vehicle_warning':
      case 'vehicle_bell':
      case 'vehicle_brake':
      case 'race_ready':
      case 'race_started':
      case 'race_checkpoint':
      case 'race_finished':
      case 'race_abandoned':
      case 'shelter_opened':
      case 'shelter_filled':
      case 'shelter_collected':
      case 'animal_petted':
      case 'animal_arrived':
      case 'workshop_opened':
      case 'craft_started':
      case 'craft_hit':
      case 'craft_cancelled':
      case 'crafted':
      case 'plan_learned':
      case 'tool_ordered':
      case 'tool_mended':
      case 'tool_sharpened':
      case 'map_object_changed':
      case 'music_opened':
      case 'music_started':
      case 'skittles_invited':
      case 'skittles_started':
      case 'skittles_aimed':
      case 'skittles_announced':
      case 'skittles_rolled':
      case 'skittles_left':
      case 'skittles_waiting':
      case 'skittles_ended':
      case 'skittles_line':
      case 'music_note':
      case 'music_finished':
      case 'music_closed':
      case 'order_opened':
      case 'order_delivered':
      case 'mail_taken':
      case 'read_opened':
      case 'listened':
      case 'fed':
      case 'wait_started':
      case 'wait_ended':
      case 'browse_opened':
      case 'wish_noted':
      case 'service_apron':
      case 'service_bell':
      case 'service_changed':
      case 'service_rushed':
      case 'service_client':
      case 'service_dropped':
      case 'service_ended':
      case 'service_opened':
      case 'service_orphan':
      case 'service_ready':
      case 'service_served':
      case 'service_shout':
      case 'service_swap':
      case 'service_ticket':
      case 'service_wrong':
      case 'tram_moved':
      case 'tram_boarded':
      case 'tram_punched':
      case 'tram_sight':
      case 'tram_gift':
      case 'tram_alighted':
      case 'tram_board_read':
      case 'tram_hurry':
      case 'rendezvous_opened':
      case 'rendezvous_met':
      case 'rendezvous_missed':
      case 'archive_seated':
      case 'archive_sent':
      case 'archive_ready':
      case 'archive_linked':
      case 'archive_missed':
      case 'archive_hinted':
      case 'archive_closed':
      case 'archive_rescue':
        break;
    }
  }
  const keyTarget = options.keyTarget ?? window;
  const veiled = (): boolean => options.veiled?.() ?? false;
  type KeyListener = (event: Event) => void;
  type KeyTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>;
  /** Le clavier, muet au noir (une touche relâchée passe toujours); `heard`: qui l'écoute. */
  const deafInTheDark = (heard: Map<KeyListener, KeyListener>): KeyTarget =>
    ({
      addEventListener(type: string, listener: unknown, opts?: unknown): void {
        if (type !== 'keydown' || typeof listener !== 'function') {
          keyTarget.addEventListener(type, listener as EventListener, opts as boolean);
          return;
        }
        const lit: KeyListener = (event) => {
          if (!veiled()) (listener as KeyListener)(event);
        };
        heard.set(listener as KeyListener, lit);
        keyTarget.addEventListener(type, lit, opts as boolean);
      },
      removeEventListener(type: string, listener: unknown, opts?: unknown): void {
        const lit = type === 'keydown' ? heard.get(listener as KeyListener) : undefined;
        if (lit !== undefined) heard.delete(listener as KeyListener);
        keyTarget.removeEventListener(type, lit ?? (listener as EventListener), opts as boolean);
      },
    }) as KeyTarget;
  // Les écrans qui écoutent la touche eux-mêmes (cuisine, musique, basse-cour) passent par ce
  // relais: Échap, qui n'arrive jamais par le DOM, peut ainsi leur être rendue par le même chemin.
  const ownKeyListeners = new Map<KeyListener, KeyListener>();
  const screenKeys = deafInTheDark(ownKeyListeners);
  /** La pêche et les consignes des scènes: sourdes au noir, sans être des écrans qu'Échap ferme. */
  const playKeys = deafInTheDark(new Map());
  const kitchen = late.station({
    name: TEXTS.notices.screen.names.kitchen,
    keyTarget: screenKeys,
    opening: 'kitchen_opened',
    create: (lot, keys) =>
      lot.createKitchen(layer, view, send, keyLabel, keys, {
        onCue: (cue) => {
          if (cue.type === 'mark')
            options.onCue?.(
              cue.kind === 'season' || cue.kind === 'plate' ? 'choix' : `cuisine-${cue.kind}`,
            );
          else if (cue.type === 'dish') options.onCue?.('poser');
        },
        ...(keysOf === undefined ? {} : { keysOf }),
      }),
  });
  const stage = late.station({
    name: TEXTS.notices.screen.names.stage,
    needs: ['music_started'],
    settles: ['music_finished', 'music_closed'],
    onWait: () => {
      send({ type: 'music_wait', on: true });
    },
    onArrive: () => {
      send({ type: 'music_wait', on: false });
    },
    keyTarget: screenKeys,
    opening: 'music_opened',
    // Au cahier, l'hôte compte ce joueur au poste: il faut lui dire qu'il s'en va.
    abandon: () => {
      send({ type: 'music_leave' });
    },
    create: (lot, keys) =>
      lot.createStage({
        layer,
        content: view.content,
        world: view.world,
        local,
        send,
        keyLabel,
        ...(keysOf === undefined ? {} : { keysOf }),
        keyTarget: keys,
        reduced,
        openGuardMs: UI_TUNING.openGuardMs,
        ...(options.stage ?? {}),
      }),
  });
  const coop = late.station({
    name: TEXTS.notices.screen.names.coop,
    keyTarget: screenKeys,
    opening: 'shelter_opened',
    create: (lot, keys) =>
      lot.createCoopScreen(layer, view, send, keyLabel, keys, UI_TUNING.openGuardMs, keysOf),
  });
  const gameMenu =
    options.gameMenu === undefined
      ? null
      : createGameMenu(layer, options.gameMenu, keyLabel, UI_TUNING.openGuardMs, keysOf, (cue) =>
          options.onCue?.(cue),
        );
  // Fin de chapitre (écran plein) et consignes des scènes à deux (gestes, jauges).
  const chapterEnd = createChapterEnd(layer, view.content, send, keyLabel, () => {
    options.onCue?.('choix');
  });
  const sceneOverlay = createSceneOverlay({
    root: layer,
    content: view.content,
    keyLabel,
    keyTarget: playKeys,
    cameraYaw: options.cameraYaw,
    busy: () =>
      editor.isOpen() ||
      gameMenu?.isOpen() === true ||
      deco.isOpen() ||
      dialogue.isOpen() ||
      shop.isOpen() ||
      workshop.isOpen() ||
      orderScreen.isOpen() ||
      worksite.isOpen() ||
      notebook.isOpen() ||
      kitchen.isOpen() ||
      stage.isOpen() ||
      coop.isOpen() ||
      chapterEnd.isOpen(),
    ...(options.projectToScreen === undefined ? {} : { projectToScreen: options.projectToScreen }),
  });
  // Répliques des scènes: le bandeau du dialogue, qui attend qu'aucun autre écran n'ait la main.
  const sceneLine = createSceneLine({
    root: layer,
    content: view.content,
    send,
    keyLabel,
    reduced,
    onBabble: options.onBabble ?? (() => undefined),
    openGuardMs: UI_TUNING.openGuardMs,
    busy: () =>
      editor.isOpen() ||
      deco.isOpen() ||
      dialogue.isOpen() ||
      shop.isOpen() ||
      workshop.isOpen() ||
      orderScreen.isOpen() ||
      worksite.isOpen() ||
      notebook.isOpen() ||
      kitchen.isOpen() ||
      stage.isOpen() ||
      coop.isOpen() ||
      chapterEnd.isOpen(),
  });
  const fishing = late.fishing(TEXTS.notices.screen.names.fishing, {
    ...{
      layer,
      content: view.content,
      world: view.world,
      local,
      aim: view.aim,
      send,
      keyLabel,
      keyTarget: playKeys,
      onCue: (cue: string) => options.onCue?.(cue),
      // Une réplique ou un geste de scène prend aussi la touche d'action, canne en main ou non.
      blocked: () => covered() || sceneLine.capturing() || sceneOverlay.active(),
    },
    ...(keysOf === undefined ? {} : { keysOf }),
    ...(options.projectToScreen === undefined ? {} : { projectToScreen: options.projectToScreen }),
  });
  const createSkittles = ({
    table,
    input,
  }: NonNullable<InterfaceOptions['skittles']>): ReturnType<typeof late.skittles> =>
    late.skittles(
      table,
      (lot, fresh) =>
        lot.createSkittlesOverlay({
          layer,
          content: view.content,
          world: view.world,
          local,
          table,
          input,
          send,
          keyLabel,
          ...(options.projectToScreen === undefined
            ? {}
            : { projectToScreen: options.projectToScreen }),
          onCue: (cue: string) => options.onCue?.(cue),
          blocked: covered,
          fresh,
          keyTarget,
        }),
      {
        name: TEXTS.notices.screen.names.skittles,
        wait: (on) => {
          send({ type: 'skittles_wait', on });
        },
        quit: () => {
          send({ type: 'skittles_quit' });
        },
        say: (news) => {
          const says = TEXTS.notices.screen.skittles;
          const text =
            news.kind === 'over'
              ? news.share > 0
                ? fill(says.won, { montant: formatEuros(news.share) })
                : says.over
              : fill(says[news.kind], {
                  nom: 'mate' in news ? nameOf(news.mate) : '',
                  touche: pad.label('act'),
                });
          hud.notice(now, 'info', text);
        },
      },
    );
  const skittles = options.skittles === undefined ? null : createSkittles(options.skittles);
  // Service de restaurant (Midi pile): ce que le poste de ce joueur a le droit de voir.
  const service = createServiceScreenOnDemand({
    layer,
    content: view.content,
    world: view.world,
    local,
    send,
    keyLabel,
    keyTarget: screenKeys,
    ...(keysOf === undefined ? {} : { keysOf }),
    ...(options.projectToScreen === undefined ? {} : { projectToScreen: options.projectToScreen }),
    busy: () => sceneLine.inScene() || dialogue.isOpen(),
    onCue: (cue: string) => options.onCue?.(cue),
  });
  // Enquête dans les archives (les Rapprochements): les papiers du pupitre de ce joueur.
  const archives = createArchiveScreenOnDemand({
    layer,
    content: view.content,
    world: view.world,
    local,
    send,
    keyLabel,
    keyTarget: screenKeys,
    ...(keysOf === undefined ? {} : { keysOf }),
    busy: () => sceneLine.inScene() || dialogue.isOpen() || chapterEnd.isOpen(),
    onCue: (cue: string) => options.onCue?.(cue),
  });
  const offEvents = view.onEvent((event) => {
    fishing.onEvent(event);
    service.onEvent(event);
    archives.onEvent(event);
    options.skittles?.table.onEvent(event);
    skittles?.onEvent(event);
    onEvent(event);
  });

  const onKey = (raw: Event): void => {
    if (!(raw instanceof KeyboardEvent)) return;
    // Le menu du jeu est modal: il lit seulement ses touches.
    if (gameMenu?.isOpen() === true) {
      if (!raw.repeat || raw.code === 'ArrowDown' || raw.code === 'ArrowUp')
        if (gameMenu.key(raw.code, menuNow)) raw.preventDefault();
      return;
    }
    // Au noir, une touche répondrait à une question que personne n'a vue.
    if (veiled()) return;
    // La fin de chapitre passe devant tout: une touche pour continuer, le reste est avalé.
    if (chapterEnd.isOpen()) {
      if (!raw.repeat && chapterEnd.key(raw.code, now)) raw.preventDefault();
      return;
    }
    if (kitchen.isOpen() || coop.isOpen() || stage.isOpen() || service.isOpen()) return;
    if (archives.isOpen()) return;
    // Les quilles lisent leurs touches par les actions du manifeste: rien d'autre ne s'ouvre. Une
    // invitation reçue écran ouvert attend: les touches restent à l'écran.
    if (skittles?.capturing() === true && !closableOpen()) return;
    // Pendant l'attente d'un écran, une touche tenue ne compte qu'une fois.
    if (raw.repeat && (raw.code === 'Space' || raw.code === 'Enter' || late.awaited() !== null))
      return;
    let used = false;
    if (editor.isOpen()) used = editor.key(raw);
    else if (deco.isOpen()) used = deco.key(raw);
    else if (dialogue.isOpen()) used = dialogue.key(raw.code, now);
    else if (shop.isOpen()) used = shop.key(raw.code, now);
    else if (workshop.isOpen()) used = workshop.key(raw.code, now);
    else if (orderScreen.isOpen()) used = orderScreen.key(raw.code, now);
    else if (worksite.isOpen()) used = worksite.key(raw.code, now);
    else if (street.isOpen()) used = street.key(raw.code, now);
    else if (tram.isOpen()) used = tram.key(raw.code, now);
    else if (notebook.isOpen()) used = notebook.key(raw.code, raw.shiftKey, now);
    else if (sceneLine.key(raw.code, now)) used = true;
    else if (pad.is('back', raw.code) && skittles?.giveUp() === true) used = true;
    // Au lit, la seconde réponse du réveil (« Dormir sans réveil »).
    else if (pad.is('confirm', raw.code) && lyingChoice() !== null) {
      const intent = lyingChoice();
      if (intent !== null) send(intent);
      used = true;
    } else if (pad.is('glance', raw.code) && !raw.repeat) {
      hud.glance(now);
      glanceUntil = now + UI_TUNING.glanceMs;
      used = true;
    } else if (pad.is('deco', raw.code) && !raw.repeat) {
      const home = decoHousingFor(view.content, view.world(), local());
      if (home !== null) deco.open(home);
      used = home !== null;
    } else if (pad.is('notebook', raw.code) && !raw.repeat) {
      notebook.open(now);
      used = true;
    }
    if (used) raw.preventDefault();
  };
  keyTarget.addEventListener('keydown', onKey);

  /** Couché, ce que fait la touche de validation: dormir sans réveil, ou couper celui qui est mis. */
  function lyingChoice(): { readonly type: 'alarm_decline' | 'alarm_cut' } | null {
    const me = local();
    const aim = me === null ? null : view.aim(me);
    if (aim?.byConfirm === true) return { type: 'alarm_cut' };
    return aim?.second === undefined ? null : { type: 'alarm_decline' };
  }

  /** Un écran de l'interface qui se ferme par Retour ou Échap est ouvert (hors menu du jeu). */
  function closableOpen(): boolean {
    return (
      editor.isOpen() ||
      deco.isOpen() ||
      dialogue.isOpen() ||
      shop.isOpen() ||
      workshop.isOpen() ||
      orderScreen.isOpen() ||
      worksite.isOpen() ||
      street.isOpen() ||
      tram.isOpen() ||
      notebook.isOpen() ||
      kitchen.isOpen() ||
      stage.isOpen() ||
      service.isOpen() ||
      archives.isOpen() ||
      coop.isOpen() ||
      chapterEnd.isOpen()
    );
  }

  /**
   * Un écran couvre l'activité en cours (pêche, quilles): il lui prend toutes les touches. Aucune
   * touche ne fait deux choses à la fois.
   */
  function covered(): boolean {
    return gameMenu?.isOpen() === true || closableOpen();
  }

  /** Rend Échap à l'écran ouvert, par le chemin de ses touches (`isBack`), sans passer par le DOM. */
  const closeScreen = (): void => {
    const back = new KeyboardEvent('keydown', { code: 'Escape', cancelable: true });
    onKey(back);
    for (const listener of [...ownKeyListeners.keys()]) listener(back);
  };

  let notebookWas = notebook.opened();
  const assistSync = createAssistSync();
  return {
    notice(text) {
      hud.notice(now, 'info', text);
    },
    blink() {
      hud.blink(now);
    },
    frame(dt) {
      const dtMs = Math.max(0, Math.min(250, dt * 1000));
      menuNow += dtMs;
      // Au noir, un avis ne vieillit pas: personne ne l'a lu.
      if (!veiled()) now += dtMs;
      layer.dataset.motion = reduced() ? 'reduced' : 'full';
      layer.style.zoom = String(
        fitScale(
          UI_SCALE_FACTOR[settingsUi().scale],
          notebookShown() || archives.isOpen(),
          window.innerWidth,
          window.innerHeight,
          archives.isOpen() ? UI_TUNING.archiveDeskPx : undefined,
        ),
      );
      const world = view.world();
      const me = local();
      layer.hidden = world === null || me === null;
      const dark = veiled();
      layer.classList.toggle('lpl-ui--noir', dark);
      if (world === null || me === null || dark) return;
      late.frame();
      // Visage à composer: l'éditeur s'ouvre dès que son code est là et que rien d'autre n'a la main.
      if (!editorShown) {
        if (!lookRevealed(world, me) || world.players[me].look !== null) editorShown = true;
        else if (!late.ready()) {
          if (!editorExpected) editor.expect();
          editorExpected = true;
        } else if (!covered()) {
          editorShown = true;
          editor.open('create', world, me);
        }
      }
      // Cran d'aide de ce joueur: redit à l'hôte tant que son état ne le porte pas.
      const assistIntent = assistSync.frame(now, world, me, settingsUi().assist);
      if (assistIntent !== null) send(assistIntent);
      // Un écran qui s'ouvre pendant le menu (dialogue d'un habitant) referme le menu sans effet.
      if (gameMenu?.isOpen() === true && closableOpen()) gameMenu.close();
      editor.frame(dt, world, me);
      dialogueScreens.frame();
      fishing.frame(dtMs / 1000);
      skittles?.frame(dtMs / 1000);
      service.frame(dtMs);
      archives.frame(dtMs);
      dialogue.sync(
        talkView(view.content, world, me),
        now,
        isDecisionChoice(view.content, world, me),
      );
      dialogue.frame(dtMs);
      notebook.frame(world, me);
      const cue = notebookCue(notebookWas, notebook.opened());
      notebookWas = notebook.opened();
      if (cue !== null) options.onCue?.(cue);
      shop.frame(world, me, now);
      workshop.frame(world, me, now);
      orderScreen.frame(world, me, now);
      worksite.frame(world, me, now);
      street.frame(world, me, now);
      tramSays(tram.frame(world, me, notebookShown()));
      kitchen.frame(dtMs);
      stage.frame(dtMs);
      deco.frame();
      coop.frame(dtMs);
      chapterEnd.frame(world, me, now);
      sceneOverlay.frame(world, me, now);
      sceneLine.frame(world, me, now, dtMs);
      // Un écran attendu n'a encore rien à montrer: ni voile ni affichage retiré d'ici là.
      const waitedMs = late.awaited();
      const awaited = waitedMs !== null;
      show(awaitedSign, waitedMs !== null && waitedMs >= UI_TUNING.awaitedSignMs);
      const { giveUp, giveUpStaked } = TEXTS.notices.screen;
      setText(
        giveUpText,
        fill(skittles?.giveUpCosts() === true ? giveUpStaked : giveUp, {
          touche: pad.label('back'),
        }),
      );
      awaitedSaid.say(
        awaitedSign.hidden
          ? ''
          : `${closed(TEXTS.notices.screen.waiting)} ${closed(giveUpText.textContent)}`,
      );
      const shopOpen =
        !awaited &&
        (shop.isOpen() ||
          workshop.isOpen() ||
          orderScreen.isOpen() ||
          worksite.isOpen() ||
          street.isOpen() ||
          tram.isOpen());
      const menu =
        notebookShown() ||
        dialogue.isOpen() ||
        shopOpen ||
        stage.isOpen() ||
        service.isOpen() ||
        archives.isOpen() ||
        skittles?.capturing() === true;
      // Pendant une scène (hors attente) ou un geste de scène, la touche d'action sert à la
      // scène: pas de bulle d'action.
      const prompt =
        menu || awaited || sceneOverlay.active() || sceneLine.hidesPrompt()
          ? null
          : (promptModel(view.content, world, me, aimShown(world, me), {
              act: keyLabel('Space'),
              board: keyLabel('Space'),
              confirm: pad.label('confirm'),
            }) ??
            (fishing.capturing() ? null : eatPrompt(view.content, world, me, pad.label('act'))));
      const stepped = stepLines.frame(world, me);
      // Une étape attend son tour: après l'avis en cours, une par une, le temps de se lire.
      if (stepped !== null) hud.queueNotice('plume', stepped.text, stepped.extraMs);
      hud.frame({
        now,
        world,
        local: me,
        prompt,
        menu: notebookShown() || shopOpen,
        yaw: options.cameraYaw(),
        needsAlways: settingsUi().needsAlways,
        toolbarAlways: settingsUi().toolbarAlways,
        questTarget: questMarker(world, me),
        otherAway:
          tramDoor.now()?.awayOf({ content: view.content, world }, me === 0 ? 1 : 0) ?? null,
      });
      vehicleGauge.frame(now, world, me, menu);
      // Rappel durable d'une décision à deux: caché sous un menu, visible pendant le dialogue.
      decisionBanner.frame(world, me, notebookShown() || shopOpen || editor.isOpen(), now);
      agenda.frame(
        now,
        world,
        notebookShown() ||
          shopOpen ||
          editor.isOpen() ||
          chapterEnd.isOpen() ||
          service.active() ||
          archives.isOpen(),
        now < glanceUntil,
        me,
      );
      if (runHint.frame(dtMs / 1000, world, me, menu || sceneLine.inScene()))
        hud.notice(now, 'info', fill(TEXTS.notices.runHint, { touche: keyLabel('ShiftLeft') }));
      layer.classList.toggle('lpl-ui--menu', notebookShown() || shopOpen);
      layer.classList.toggle('lpl-ui--scene', sceneLine.inScene());
      layer.classList.toggle('lpl-ui--deco', !awaited && deco.isOpen());
      layer.classList.toggle('lpl-ui--service', service.active());
      layer.classList.toggle('lpl-ui--tram', tram.riding());
      layer.classList.toggle('lpl-ui--archives', archives.isOpen());
    },
    capturing() {
      return (
        editor.isOpen() ||
        // Un écran attendu, visible ou non, garde le joueur en place: Retour ou Échap le libère.
        late.awaited() !== null ||
        dialogue.isOpen() ||
        notebook.isOpen() ||
        shop.isOpen() ||
        workshop.isOpen() ||
        orderScreen.isOpen() ||
        worksite.isOpen() ||
        street.isOpen() ||
        tram.isOpen() ||
        kitchen.isOpen() ||
        stage.isOpen() ||
        deco.isOpen() ||
        fishing.capturing() ||
        skittles?.capturing() === true ||
        service.isOpen() ||
        archives.isOpen() ||
        coop.isOpen() ||
        chapterEnd.isOpen() ||
        sceneLine.capturing() ||
        gameMenu?.isOpen() === true
      );
    },
    escape() {
      if (gameMenu === null) return false;
      // L'attente de sa partie de quilles: Échap y renonce, comme Retour.
      if (!closableOpen() && !gameMenu.isOpen() && skittles?.giveUp() === true) return true;
      handleEscape({
        // Au noir, un écran resté ouvert ne se voit pas: Échap mène au menu, comme sans lui.
        screenOpen: () => !veiled() && closableOpen(),
        closeScreen,
        menuOpen: () => gameMenu.isOpen(),
        openMenu: () => {
          gameMenu.open(menuNow);
        },
        closeMenu: () => {
          gameMenu.close();
        },
      });
      return true;
    },
    dispose() {
      thumbs?.disconnect();
      offEvents();
      fishing.dispose();
      skittles?.dispose();
      service.dispose();
      archives.dispose();
      keyTarget.removeEventListener('keydown', onKey);
      hud.dispose();
      vehicleGauge.dispose();
      decisionBanner.dispose();
      agenda.dispose();
      dialogue.dispose();
      notebook.dispose();
      shop.dispose();
      workshop.dispose();
      orderScreen.dispose();
      worksite.dispose();
      street.dispose();
      tram.dispose();
      editor.dispose();
      kitchen.dispose();
      stage.dispose();
      gameMenu?.dispose();
      deco.dispose();
      coop.dispose();
      chapterEnd.dispose();
      sceneOverlay.dispose();
      sceneLine.dispose();
      layer.remove();
    },
  };
}
