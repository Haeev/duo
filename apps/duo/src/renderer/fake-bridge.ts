// Faux pont: imite preload-platform dans Chromium seul (ADR 0012, point 9), avec
// des scénarios nommés pour les tests d'interface et les captures. Il ne contient
// aucune règle de la plateforme: juste assez pour parcourir les écrans.
import type { DuoApi, IntentResult } from '../shared/ipc';
import type { UpdateFailureReason } from '../shared/updates';
import type {
  AppState,
  BlockedInvitationView,
  BrokenGameView,
  GameSummary,
  MatchView,
  SalonView,
  SaveCopyView,
  SaveNoteView,
  SaveTroubleView,
} from '../shared/state';

const THUMBNAIL =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#2a3a5c"/><circle cx="11" cy="3" r="1.4" fill="#ffc857"/><path d="M0 9 L5 4 L9 7 L12 5 L16 9Z" fill="#3e6b4f"/></svg>',
  );

const GAME: GameSummary = {
  id: 'jeu-temoin',
  name: 'Jeu témoin',
  version: '1.0.0',
  mode: 'coop',
  play: 'session',
  durationMinutes: [20, 40],
  description: 'Un petit jeu à deux pour éprouver toute la chaîne.',
  thumbnailUrl: THUMBNAIL,
  actions: [
    { id: 'move-up', label: 'Avancer', keys: ['KeyW'], mouse: [] },
    { id: 'move-left', label: 'Aller à gauche', keys: ['KeyA'], mouse: [] },
    { id: 'act', label: 'Agir', keys: ['Space'], mouse: ['left'] },
  ],
  saves: { help: 'Le jeu enregistre à l’aube et en quittant.', onExit: true },
  lastSave: { label: 'Jour 3', writtenAt: Date.now() - 86_400_000 },
  update: null,
};

const BASE: AppState = {
  appVersion: '0.1.0',
  platform: 'darwin',
  profile: { pseudo: 'Camille', color: 'orb' },
  setup: { networkAccepted: true, done: true },
  settings: { reducedMotion: null, uiScale: 1 },
  fullscreen: false,
  peer: { status: 'present', profile: { pseudo: 'Sacha', color: 'crescent' } },
  games: [GAME],
  salon: null,
  invitation: null,
  match: null,
  end: null,
  notice: null,
  toasts: [],
  pairing: null,
  quitConfirm: false,
  closing: false,
  closingTrouble: null,
  updateCheck: { kind: 'ok' },
  appUpdate: null,
};

const SALON: SalonView = {
  role: 'host',
  game: GAME,
  news: {
    version: GAME.version,
    whatsNew: 'Deux nouvelles cartes et des touches plus faciles à retrouver dans le salon.',
    notes: [
      {
        version: '1.0.0',
        title: 'Deux cartes de plus',
        changes: [
          'La carte du Port et celle du Moulin rejoignent les trois premières.',
          'Les touches du jeu s’affichent dans le salon selon ton clavier.',
        ],
      },
      {
        version: '0.9.0',
        title: 'Première version',
        changes: ['Trois cartes, la sauvegarde à l’aube et en quittant.'],
      },
    ],
    isNew: true,
  },
  history: [
    {
      matchId: 'seance-2',
      endedAt: Date.now() - 86_400_000,
      durationMs: 47 * 60_000,
      result: 'session',
      progress: 0.35,
      stats: [
        { label: 'Jours vécus', value: '2' },
        { label: 'Étapes de quête franchies', value: '4' },
        { label: 'Entrées de collection ajoutées', value: '3' },
      ],
      elsewhere: false,
    },
    {
      matchId: 'seance-1',
      endedAt: Date.now() - 3 * 86_400_000,
      durationMs: 3 * 60_000,
      result: 'interrupted',
      progress: 0.2,
      stats: [],
      elsewhere: false,
    },
  ],
  total: {
    sessions: 12,
    ignored: 1,
    minMinutes: 5,
    elsewhere: 0,
    durationMs: 14 * 3_600_000 + 20 * 60_000,
    stats: [
      { label: 'Jours vécus', value: 41 },
      { label: 'Étapes de quête franchies', value: 63 },
      { label: 'Entrées de collection ajoutées', value: 1204 },
    ],
    versus: null,
  },
  fullHistory: null,
  localSave: null,
  setAside: [
    {
      id: 'a'.repeat(64),
      label: 'Jour 2',
      writtenAt: Date.now() - 90_000_000,
      reason: 'previous',
      held: false,
      progress: 0.3,
      elsewhere: false,
      ahead: false,
    },
  ],
  moreCopies: false,
  saveNote: null,
  saveProgress: 0.35,
  saveSyncing: false,
  hostChooses: false,
  peerCopy: 'up-to-date',
  saveChoice: 'continue',
  save: GAME.lastSave,
  selfReady: false,
  peerReady: true,
  peerSeat: 'joined',
  countdownEndsAt: null,
  versionGap: null,
};

const UNRECEIVED = {
  kind: 'unreceived',
  label: 'Aubrune, jour 40, 21 h 05',
  writtenAt: Date.now() - 3_600_000,
  cause: 'locked',
  other: false,
  accepted: false,
} as const;

const MATCH: MatchView = {
  role: 'host',
  game: GAME,
  phase: 'playing',
  selfLoading: 1,
  peerLoading: 1,
  loadingSince: Date.now(),
  pausedBy: { self: false, peer: false },
  resumeReady: { self: false, peer: false },
  resumeEndsAt: null,
  linkLostSince: null,
  peerBack: false,
  hintUntil: null,
  escapeOwned: false,
  localPanel: null,
  saveTrouble: null,
  saveBand: null,
  settingsUnread: false,
};

const TROUBLE: SaveTroubleView = {
  what: 'save',
  cause: 'disk-full',
  lastSavedAt: Date.now() - 1_500_000,
};

type FoundNote = Extract<SaveNoteView, { kind: 'found' }>;

/** Une sauvegarde retrouvée que Duo ne sait pas classer face aux autres. */
function withoutRank(note: FoundNote): FoundNote {
  const ranked = { ...note };
  delete ranked.latest;
  return ranked;
}

const BROKEN_WHY: Partial<Record<string, NonNullable<BrokenGameView['why']>>> = {
  'jeu-abime-tenu': 'held',
  'jeu-abime-muet': 'stuck',
  'jeu-abime-repris': 'taken',
  'jeu-abime-refuse': 'refused',
  'jeu-abime-duo-ancien': 'unsupported',
  'jeu-abime-introuvable': 'not-found',
};

const DUO_UPDATE: NonNullable<AppState['appUpdate']> = {
  kind: 'download',
  version: '0.6.0',
  summary: 'Une version de Duo plus récente.',
  file: 'Duo-Windows.exe',
};

const BLOCKED_WHY: Partial<Record<string, NonNullable<BlockedInvitationView['why']>>> = {
  'invitation-jeu-sans-place': 'disk-full',
  'invitation-jeu-tenu': 'held',
  'invitation-jeu-muet': 'stuck',
  'invitation-jeu-duo': 'unsupported',
};

const UPDATE_WHY: Partial<Record<string, UpdateFailureReason>> = {
  'maj-disque-plein': 'disk-full',
  'maj-tenue': 'held',
  'maj-lente': 'slow',
  'maj-refusee': 'refused',
  'maj-echec': 'other',
};

const BLOCKED: Partial<Record<string, NonNullable<BlockedInvitationView['reason']>>> = {
  'invitation-jeu-abime': 'broken',
  'invitation-jeu-absent': 'absent',
  'invitation-jeu-repare': 'mending',
  'invitation-jeu-en-lecture': 'reading',
  'invitation-jeu-en-route': 'downloading',
  'invitation-jeu-indisponible': 'unavailable',
  'invitation-jeu-sans-place': 'unavailable',
  'invitation-jeu-tenu': 'unavailable',
  'invitation-jeu-muet': 'unavailable',
  'invitation-jeu-duo': 'unavailable',
};

function scenarioState(name: string | null): AppState {
  switch (name) {
    case 'premier-lancement':
      return {
        ...BASE,
        profile: null,
        setup: { networkAccepted: false, done: false },
        peer: { status: 'unknown' },
      };
    case 'accueil-absent':
      return {
        ...BASE,
        peer: { status: 'absent', profile: { pseudo: 'Sacha', color: 'crescent' } },
      };
    case 'jeu-abime-repare':
    case 'jeu-abime-disque-plein':
    case 'jeu-abime-hors-ligne':
    case 'jeu-abime-retenu':
    case 'jeu-abime-tenu':
    case 'jeu-abime-muet':
    case 'jeu-abime-repris':
    case 'jeu-abime-refuse':
    case 'jeu-abime-duo-ancien':
    case 'jeu-abime-introuvable':
    case 'jeu-abime-telecharge':
      return {
        ...BASE,
        games: [],
        updateCheck: { kind: name === 'jeu-abime-hors-ligne' ? 'unreachable' : 'ok' },
        brokenGames: [
          {
            id: GAME.id,
            name: GAME.name,
            state:
              name === 'jeu-abime-disque-plein'
                ? 'disk-full'
                : name === 'jeu-abime-hors-ligne'
                  ? 'offline'
                  : name === 'jeu-abime-repare' || name === 'jeu-abime-telecharge'
                    ? 'mending'
                    : 'failed',
            ...(BROKEN_WHY[name] === undefined ? {} : { why: BROKEN_WHY[name] }),
            update:
              name === 'jeu-abime-telecharge'
                ? { kind: 'downloading', version: GAME.version, progress: 0.4 }
                : null,
          },
        ],
      };
    case 'maj-hors-ligne':
    case 'maj-coupee':
    case 'maj-disque-plein':
    case 'maj-tenue':
    case 'maj-refusee':
    case 'maj-echec':
    case 'recente-abimee':
    case 'recente-abimee-attente':
    case 'recente-abimee-en-route':
    case 'recente-abimee-manquee':
    case 'recente-en-attente':
    case 'recente-en-attente-redemandee':
    case 'recente-en-attente-sans-internet':
    case 'recente-en-attente-echec':
    case 'recente-en-attente-autre':
    case 'recente-en-attente-injoignable':
    case 'recente-en-attente-ici':
    case 'maj-acceptee':
    case 'maj-acceptee-en-route':
    case 'maj-lente': {
      const why = UPDATE_WHY[name];
      const game: GameSummary = name.startsWith('recente')
        ? {
            ...GAME,
            ...(name === 'recente-abimee-attente'
              ? {
                  newerBroken: 'waiting',
                  newerView: { id: GAME.id, name: GAME.name, state: 'disk-full', update: null },
                }
              : name.startsWith('recente-en-attente')
                ? {
                    parkedVersion: '1.1.0',
                    ...(name.endsWith('redemandee') || name.endsWith('injoignable')
                      ? { returnAsked: true as const }
                      : {}),
                    ...(name.endsWith('-ici')
                      ? { returnAsked: true as const, returning: true as const }
                      : {}),
                    ...(name.endsWith('-autre')
                      ? {
                          update: { kind: 'downloading' as const, version: '1.2.0', progress: 0.4 },
                        }
                      : {}),
                    // Accord donné avant la coupure: la recherche le garde (updater.ts).
                    ...(name.endsWith('injoignable')
                      ? {
                          update: {
                            kind: 'available' as const,
                            version: '1.1.0',
                            playAnyway: true,
                          },
                        }
                      : {}),
                  }
                : { newerBroken: 'mending' }),
            ...(name === 'recente-abimee-manquee'
              ? {
                  update: {
                    kind: 'failed',
                    version: '1.1.0',
                    playAnyway: false,
                    cause: 'download',
                  },
                }
              : {}),
            ...(name === 'recente-abimee-en-route'
              ? { update: { kind: 'downloading', version: '1.1.0', progress: 0.4 } }
              : {}),
          }
        : {
            ...GAME,
            update:
              name === 'maj-acceptee-en-route'
                ? { kind: 'downloading', version: '1.1.0', progress: 0.4, playAnyway: true }
                : {
                    kind: 'failed',
                    version: '1.1.0',
                    playAnyway: name === 'maj-acceptee',
                    cause: why === undefined || why === 'slow' ? 'download' : 'install',
                    ...(why === undefined ? {} : { why }),
                  },
          };
      return {
        ...BASE,
        games: [game],
        updateCheck: {
          kind:
            name === 'maj-hors-ligne' || name.endsWith('redemandee') || name.endsWith('injoignable')
              ? 'unreachable'
              : 'ok',
        },
      };
    }
    case 'invitation-jeu-abime':
    case 'invitation-jeu-absent':
    case 'invitation-jeu-repare':
    case 'invitation-jeu-en-lecture':
    case 'invitation-jeu-en-route':
    case 'invitation-jeu-sans-place':
    case 'invitation-jeu-tenu':
    case 'invitation-jeu-muet':
    case 'invitation-jeu-duo':
    case 'invitation-jeu-indisponible': {
      const reason = BLOCKED[name] ?? 'absent';
      const broken = reason === 'broken' || reason === 'mending';
      return {
        ...BASE,
        games: [],
        brokenGames: broken
          ? [
              {
                id: GAME.id,
                name: GAME.name,
                state: reason === 'mending' ? 'mending' : 'failed',
                update: null,
              },
            ]
          : [],
        blockedInvitation: {
          from: { pseudo: 'Sacha', color: 'crescent' },
          gameId: GAME.id,
          gameName: broken || reason === 'downloading' ? GAME.name : null,
          broken,
          reason,
          ...(BLOCKED_WHY[name] === undefined ? {} : { why: BLOCKED_WHY[name] }),
        },
      };
    }
    case 'invitation':
    case 'invitation-maj-ratee':
      return {
        ...BASE,
        invitation: {
          from: { pseudo: 'Sacha', color: 'crescent' },
          game:
            name === 'invitation'
              ? GAME
              : {
                  ...GAME,
                  update: {
                    kind: 'failed',
                    version: '1.1.0',
                    playAnyway: false,
                    cause: 'install',
                    why: 'disk-full',
                  },
                },
          saveChoice: 'new',
          save: null,
        },
      };
    case 'salon-maj-acceptee':
    case 'salon-maj-acceptee-decompte': {
      const counting = name.endsWith('decompte');
      return {
        ...BASE,
        salon: {
          ...SALON,
          selfReady: counting,
          peerReady: counting,
          countdownEndsAt: counting ? Date.now() + 60_000 : null,
          game: {
            ...GAME,
            update: { kind: 'failed', version: '1.1.0', playAnyway: true, cause: 'download' },
          },
        },
      };
    }
    case 'salon-versions-hote':
    case 'salon-versions-invite':
    case 'salon-versions-hors-ligne':
    case 'salon-versions-echec':
    case 'salon-versions-duo':
    case 'salon-versions-duo-trouve':
    case 'salon-versions-duo-dernier':
    case 'salon-versions-tenue':
    case 'salon-versions-serveur':
    case 'salon-versions-introuvable':
    case 'salon-versions-refus':
    case 'salon-versions-refus-hors-ligne':
    case 'salon-versions-fichier-abime':
    case 'salon-versions-fichier-abime-hote':
    case 'salon-versions-aboutit':
    case 'salon-versions-attente-hors-ligne':
      return {
        ...BASE,
        updateCheck:
          name === 'salon-versions-serveur'
            ? { kind: 'unreachable', answered: true }
            : { kind: name.endsWith('hors-ligne') ? 'unreachable' : 'ok' },
        ...(name === 'salon-versions-duo-trouve' ? { appUpdate: DUO_UPDATE } : {}),
        ...(name === 'salon-versions-duo-dernier' ? { duoIsLatest: true } : {}),
        salon: {
          ...SALON,
          ...(name === 'salon-versions-attente-hors-ligne'
            ? {
                game: {
                  ...GAME,
                  update: { kind: 'available', version: '1.1.0', playAnyway: true },
                },
              }
            : {}),
          ...(name.startsWith('salon-versions-fichier-abime')
            ? {
                game: {
                  ...GAME,
                  update: {
                    kind: 'failed',
                    version: '1.1.0',
                    playAnyway: false,
                    cause: 'integrity',
                  },
                },
              }
            : {}),
          ...(name === 'salon-versions-echec' || name.startsWith('salon-versions-refus')
            ? {
                game: {
                  ...GAME,
                  update: {
                    kind: 'failed',
                    version: '1.1.0',
                    playAnyway: name === 'salon-versions-echec',
                    cause: 'install',
                    why: 'disk-full',
                  },
                },
              }
            : {}),
          role: name.endsWith('-hote') ? 'host' : 'guest',
          selfReady: false,
          peerReady: false,
          versionGap:
            name === 'salon-versions-hote'
              ? { kind: 'peer-older', peerVersion: '1.0.0', selfVersion: '1.1.0' }
              : {
                  kind: 'self-older',
                  peerVersion: '1.1.0',
                  selfVersion: '1.0.0',
                  ...(name.startsWith('salon-versions-duo') ? { needsDuo: true } : {}),
                  ...(name === 'salon-versions-tenue' ? { settling: true } : {}),
                  ...(name === 'salon-versions-introuvable' ? { notFound: true } : {}),
                },
        },
      };
    case 'import-en-cours':
      return { ...BASE, importing: true };
    case 'fichier-plus-ancien':
    case 'fichier-plus-ancien-egal':
    case 'fichier-plus-ancien-autre':
    case 'fichier-plus-ancien-deja':
      return {
        ...BASE,
        games: [],
        brokenGames: [{ id: GAME.id, name: GAME.name, state: 'offline', update: null }],
        notice: {
          kind: 'older-package',
          gameName: GAME.name,
          version: name.endsWith('deja') ? '1.0.5' : '1.0.0',
          broken: '1.1.0',
          peer:
            name === 'fichier-plus-ancien'
              ? null
              : { name: 'Sacha', version: /egal|deja/.test(name) ? '1.0.0' : '1.1.0' },
          playing: name.endsWith('deja') ? '1.0.0' : null,
        },
      };
    case 'jeu-tombe-abime':
      return {
        ...BASE,
        games: [],
        brokenGames: [
          { id: GAME.id, name: GAME.name, state: 'failed', why: 'taken', update: null },
        ],
        notice: {
          kind: 'game-crashed',
          gameName: GAME.name,
          where: 'self',
          salonClosed: true,
          fate: 'lost',
          saveTrouble: null,
          lastSavedAt: TROUBLE.lastSavedAt,
        },
      };
    case 'jeu-erreur-nommee':
      return {
        ...BASE,
        salon: SALON,
        notice: {
          kind: 'game-crashed',
          gameName: GAME.name,
          where: 'self',
          detail: 'Fiche fausse: donnees/recettes/tarte.json, champ « duree » absent',
          fate: 'lost',
          saveTrouble: null,
          lastSavedAt: TROUBLE.lastSavedAt,
        },
      };
    case 'jeux-illisibles':
    case 'jeux-en-lecture':
    case 'jeux-illisibles-fourni':
      return {
        ...BASE,
        games: name === 'jeux-illisibles-fourni' ? [GAME] : [],
        gamesFolder: name !== 'jeux-en-lecture' ? 'unreadable' : 'reading',
      };
    case 'jeu-retenu':
    case 'jeu-retenu-plante':
      return {
        ...BASE,
        games: [],
        brokenGames: [{ id: GAME.id, name: GAME.name, state: 'mending', update: null, held: true }],
        notice:
          name === 'jeu-retenu'
            ? { kind: 'game-broken', gameName: GAME.name, held: true }
            : {
                kind: 'game-crashed',
                gameName: GAME.name,
                where: 'self',
                salonClosed: true,
                held: true,
                fate: 'lost',
                saveTrouble: null,
                lastSavedAt: TROUBLE.lastSavedAt,
              },
      };
    case 'recente-retenue':
      return {
        ...BASE,
        games: [{ ...GAME, newerBroken: 'mending', newerHeld: true }],
      };
    case 'invitation-jeu-retenu':
      return {
        ...BASE,
        games: [],
        brokenGames: [{ id: GAME.id, name: GAME.name, state: 'mending', update: null, held: true }],
        blockedInvitation: {
          from: { pseudo: 'Sacha', color: 'crescent' },
          gameId: GAME.id,
          gameName: GAME.name,
          broken: true,
          reason: 'mending',
          held: true,
        },
      };
    case 'jeu-trouve-abime':
      return {
        ...BASE,
        games: [],
        brokenGames: [{ id: GAME.id, name: GAME.name, state: 'failed', update: null }],
        notice: { kind: 'game-broken', gameName: GAME.name },
      };
    case 'invitation-recherche':
      return {
        ...BASE,
        updateCheck: { kind: 'checking' },
        invitation: {
          from: { pseudo: 'Sacha', color: 'crescent' },
          game: GAME,
          saveChoice: 'new',
          save: null,
        },
      };
    case 'maj-serveur':
      return {
        ...BASE,
        games: [
          {
            ...GAME,
            update: { kind: 'failed', version: '1.1.0', playAnyway: false, cause: 'download' },
          },
        ],
        updateCheck: { kind: 'unreachable', answered: true },
      };
    case 'versions-refusees':
      return {
        ...BASE,
        salon: SALON,
        notice: { kind: 'versions-differ', gameName: GAME.name },
      };
    case 'salon-hote':
      return { ...BASE, salon: SALON };
    case 'salon-attente':
      return { ...BASE, salon: { ...SALON, peerSeat: 'waiting', peerReady: false } };
    case 'salon-invite':
      return { ...BASE, salon: { ...SALON, role: 'guest', selfReady: true, peerReady: false } };
    case 'decompte':
      return { ...BASE, salon: { ...SALON, selfReady: true, countdownEndsAt: Date.now() + 2500 } };
    case 'chargement':
      return {
        ...BASE,
        match: { ...MATCH, phase: 'loading', selfLoading: 0.8, peerLoading: null },
      };
    case 'indice-menu':
      return {
        ...BASE,
        match: { ...MATCH, escapeOwned: true, hintUntil: Date.now() + 3_600_000 },
      };
    case 'panneau-reglages':
      return { ...BASE, match: { ...MATCH, escapeOwned: true, localPanel: 'settings' } };
    case 'panneau-quitter':
      return { ...BASE, match: { ...MATCH, escapeOwned: true, localPanel: 'leave' } };
    case 'pause':
      return {
        ...BASE,
        match: { ...MATCH, phase: 'paused', pausedBy: { self: false, peer: true } },
      };
    case 'coupure':
      return {
        ...BASE,
        match: { ...MATCH, phase: 'link-lost', linkLostSince: Date.now() - 42_000 },
      };
    case 'fin':
      return {
        ...BASE,
        salon: SALON,
        end: {
          game: GAME,
          kind: 'session',
          durationMs: 4_320_000,
          saved: true,
          fate: 'saved',
          saveTrouble: null,
          lastSavedAt: null,
          outcome: null,
          winner: null,
          stats: [
            { label: 'Journées vécues', value: '8' },
            { label: 'Commande remplie', value: '4 sur 4' },
            { label: 'Meubles posés', value: '9' },
          ],
        },
      };
    case 'fin-sans-salon':
      return { ...scenarioState('fin'), salon: null };
    case 'fin-non-enregistree': {
      const base = scenarioState('fin');
      if (base.end === null) return base;
      return {
        ...base,
        end: {
          ...base.end,
          saved: false,
          fate: 'lost',
          saveTrouble: TROUBLE,
          lastSavedAt: TROUBLE.lastSavedAt,
        },
      };
    }
    case 'sauvegarde-echec':
      return { ...BASE, match: { ...MATCH, saveTrouble: TROUBLE, saveBand: 'failed' } };
    case 'pause-sauvegarde-echec':
      return {
        ...BASE,
        match: {
          ...MATCH,
          phase: 'paused',
          pausedBy: { self: true, peer: false },
          saveTrouble: TROUBLE,
        },
      };
    case 'salon-divergence':
      return {
        ...BASE,
        salon: {
          ...SALON,
          saveNote: {
            kind: 'conflict',
            kept: 'Aubrune, jour 40, 21 h 05',
            keptAt: Date.now() - 3_600_000,
            otherAt: Date.now() - 200_000_000,
            other: 'Aubrune, jour 2',
          },
          setAside: [
            {
              id: 'b'.repeat(64),
              label: 'Aubrune, jour 2, 9 h 30',
              writtenAt: Date.now() - 200_000_000,
              reason: 'conflict',
              held: false,
              progress: 0.3,
              elsewhere: false,
              ahead: false,
            },
            {
              id: 'c'.repeat(64),
              label: 'Aubrune, jour 17, 22 h 10 (Camille et Sacha)',
              writtenAt: Date.now() - 900_000_000,
              reason: 'replaced',
              held: false,
              progress: 0.3,
              elsewhere: false,
              ahead: false,
            },
            ...SALON.setAside,
            {
              id: 'd'.repeat(64),
              label: '',
              writtenAt: null,
              reason: 'previous',
              held: false,
              progress: null,
              elsewhere: false,
              ahead: false,
            },
          ],
        },
      };
    // La comparaison finit une seconde et demie après l'ouverture (`createFakeBridge`).
    case 'salon-comparaison-finie':
    case 'salon-comparaison':
      return { ...BASE, salon: { ...SALON, saveSyncing: true, peerCopy: 'pending' } };
    case 'salon-duo-ancien':
      return {
        ...BASE,
        salon: { ...SALON, saveChoice: 'new', save: null, setAside: [], peerCopy: 'unsupported' },
      };
    case 'salon-duo-ancien-avec-partie':
      return { ...BASE, salon: { ...SALON, peerCopy: 'unsupported' } };
    case 'salon-duo-ancien-invite':
      return {
        ...BASE,
        salon: {
          ...SALON,
          role: 'guest',
          setAside: [],
          saveProgress: null,
          peerCopy: 'unsupported',
        },
      };
    // La partie manquante arrive deux secondes et demie après l'ouverture (`createFakeBridge`).
    case 'salon-partie-arrivee-entre-temps':
    case 'salon-partie-pas-recue':
      return { ...BASE, salon: { ...SALON, peerCopy: null, saveNote: UNRECEIVED } };
    case 'salon-partie-illisible-en-face':
      return {
        ...BASE,
        salon: {
          ...SALON,
          peerCopy: null,
          saveNote: { ...UNRECEIVED, label: '', writtenAt: null, cause: 'unread' },
        },
      };
    case 'rattachement':
    case 'rattachement-inconnu':
    case 'rattachement-ici':
    case 'rattachement-attente':
    case 'rattachement-muet':
    case 'rattachement-plus-tard':
    case 'rattachement-premier-lancement':
      return {
        ...BASE,
        setup: { networkAccepted: true, done: name !== 'rattachement-premier-lancement' },
        peer: { status: 'unknown' },
        pairing: {
          kind:
            name === 'rattachement-inconnu'
              ? 'unknown'
              : name === 'rattachement-ici'
                ? 'asked'
                : 'known',
          name: 'Sacha',
          code: name === 'rattachement-muet' ? null : '482913',
          accepted: name === 'rattachement-attente',
          peerAccepted: false,
          silent: name === 'rattachement-muet',
          open: name !== 'rattachement-plus-tard' && name !== 'rattachement-premier-lancement',
        },
      };
    case 'horloge-ici':
    case 'horloge-labas':
    case 'horloge-salon':
      return {
        ...BASE,
        ...(name === 'horloge-salon' ? { salon: SALON } : {}),
        clocks: {
          wrong: name === 'horloge-ici' ? 'self' : name === 'horloge-labas' ? 'peer' : 'unknown',
          here: Date.UTC(2020, 0, 1, 11, 4),
          there: Date.UTC(2026, 11, 29, 18, 40),
        },
      };
    case 'memoire-refaite':
      return { ...BASE, toasts: [{ id: 1, kind: 'memory-remade', name: '' }] };
    case 'rattachement-parti':
    case 'rattachement-relie-a-part':
      return {
        ...BASE,
        toasts: [
          {
            id: 1,
            kind: name === 'rattachement-parti' ? 'pairing-gone' : 'paired-apart',
            name: 'Sacha',
          },
        ],
      };
    // Duo 0.4 n'effaçait rien et ne nommait rien: trente lignes, dont deux sans date.
    case 'salon-sans-nom':
      return {
        ...BASE,
        salon: {
          ...SALON,
          moreCopies: true,
          setAside: [
            ...SALON.setAside,
            {
              ...SALON.setAside[0],
              id: 'e'.repeat(64),
              label: 'Aubrune, jour 12, 8 h 00',
              clock: true,
              held: false,
            } as SaveCopyView,
            ...Array.from({ length: 30 }, (_, index): SaveCopyView => ({
              id: String(index).padStart(4, '0').padEnd(64, '0'),
              label: '',
              writtenAt: index < 28 ? Date.now() - 90_000_000 - index * 300_000 : null,
              reason: 'archived',
              held: false,
              progress: null,
              elsewhere: false,
              ahead: false,
            })),
          ],
        },
      };
    case 'salon-autre-ordinateur':
      return {
        ...BASE,
        salon: {
          ...SALON,
          total: SALON.total === null ? null : { ...SALON.total, elsewhere: 9 },
          history: SALON.history.map((item, index) => ({ ...item, elsewhere: index === 1 })),
        },
      };
    case 'salon-partie-pas-livree':
      return {
        ...BASE,
        salon: {
          ...SALON,
          role: 'guest',
          setAside: [],
          peerCopy: null,
          saveNote: {
            kind: 'undelivered',
            label: UNRECEIVED.label,
            writtenAt: UNRECEIVED.writtenAt,
            cause: 'locked',
            without: false,
          },
        },
      };
    case 'salon-decompte-historique':
      return {
        ...BASE,
        salon: {
          ...SALON,
          selfReady: true,
          fullHistory: SALON.history,
          countdownEndsAt: Date.now() + 60_000,
        },
      };
    case 'salon-duo-ancien-invite-avec-partie':
      return {
        ...BASE,
        salon: {
          ...SALON,
          role: 'guest',
          setAside: [],
          saveProgress: null,
          peerCopy: 'unsupported',
          localSave: { label: 'Aubrune, jour 40, 21 h 05', writtenAt: Date.now() - 86_400_000 },
        },
      };
    case 'pause-hote-n-enregistre-plus':
      return {
        ...BASE,
        match: {
          ...MATCH,
          role: 'guest',
          phase: 'paused',
          pausedBy: { self: true, peer: false },
          saveTrouble: { ...TROUBLE, what: 'host' },
        },
      };
    case 'salon-parties-anciennes':
      return {
        ...BASE,
        salon: {
          ...SALON,
          setAside: [
            {
              id: 'b'.repeat(64),
              label: 'Aubrune, jour 2, 9 h 30',
              writtenAt: Date.now() - 200_000_000,
              reason: 'conflict',
              held: true,
              progress: 0.3,
              elsewhere: false,
              ahead: false,
            },
            {
              id: 'c'.repeat(64),
              label: 'Aubrune, jour 17, 22 h 10',
              writtenAt: Date.now() - 9_000_000_000,
              reason: 'archived',
              held: false,
              progress: 0.3,
              elsewhere: false,
              ahead: false,
            },
          ],
        },
      };
    case 'salon-choix':
    case 'salon-choix-invite':
      return {
        ...BASE,
        salon: {
          ...SALON,
          role: name === 'salon-choix' ? 'host' : 'guest',
          hostChooses: name === 'salon-choix-invite',
          setAside: [],
          peerCopy: null,
          saveNote: {
            kind: 'choice',
            here: {
              label: 'Aubrune, jour 12, 18 h 20',
              progress: 0.12,
              writtenAt: Date.now() - 86_400_000,
              durationMs: 80 * 60_000,
            },
            there: {
              label: 'Aubrune, jour 40, 21 h 05',
              progress: 0.35,
              writtenAt: Date.now() - 40 * 86_400_000,
              durationMs: null,
            },
          },
        },
      };
    case 'salon-partie-ailleurs':
    case 'salon-partie-ailleurs-invite':
      return {
        ...BASE,
        salon: {
          ...SALON,
          role: name === 'salon-partie-ailleurs' ? 'host' : 'guest',
          saveChoice: 'new',
          save: null,
          setAside: [],
          peerCopy: null,
          saveNote: {
            kind: 'elsewhere',
            where: name === 'salon-partie-ailleurs' ? 'there' : 'here',
          },
        },
      };
    case 'salon-divergence-absente':
      return {
        ...BASE,
        salon: {
          ...SALON,
          setAside: [],
          saveNote: {
            kind: 'conflict',
            kept: 'Aubrune, jour 40, 21 h 05',
            keptAt: Date.now() - 3_600_000,
            otherAt: Date.now() - 200_000_000,
            other: 'Aubrune, jour 2, 9 h 30',
            absent: true,
          },
        },
      };
    case 'salon-partie-laissee':
      return {
        ...BASE,
        salon: {
          ...SALON,
          role: 'guest',
          setAside: [],
          peerCopy: null,
          peerReady: false,
          saveNote: {
            kind: 'undelivered',
            label: UNRECEIVED.label,
            writtenAt: UNRECEIVED.writtenAt,
            cause: 'locked',
            without: true,
          },
        },
      };
    case 'salon-partie-trop-grosse':
      return {
        ...BASE,
        salon: { ...SALON, peerCopy: null, saveNote: { ...UNRECEIVED, cause: 'too-large' } },
      };
    case 'salon-sauvegarde-retrouvee':
    case 'salon-sauvegarde-retrouvee-en-face':
    case 'salon-sauvegarde-retrouvee-invite':
      return {
        ...BASE,
        salon: {
          ...SALON,
          role: name === 'salon-sauvegarde-retrouvee-invite' ? 'guest' : 'host',
          hostChooses: name === 'salon-sauvegarde-retrouvee-invite',
          peerCopy: null,
          save: { label: 'Aubrune, jour 39, 7 h 30', writtenAt: Date.now() - 2 * 86_400_000 },
          moreCopies: true,
          saveNote: {
            kind: 'found',
            where: name === 'salon-sauvegarde-retrouvee-en-face' ? 'there' : 'here',
            left: false,
            progress: 0.41,
            currentProgress: 0.38,
            id: 'b'.repeat(64),
            label: 'Aubrune, jour 41, 23 h 50',
            writtenAt: Date.now() - 86_400_000,
            latest: true,
            current: 'Aubrune, jour 39, 7 h 30',
            currentAt: Date.now() - 2 * 86_400_000,
          },
        },
      };
    case 'salon-sauvegarde-doute':
    case 'salon-sauvegarde-doute-invite':
    case 'salon-sauvegarde-doute-neuve':
    case 'salon-sauvegarde-horloge':
    case 'salon-sauvegarde-horloge-invite':
    case 'salon-sauvegarde-horloge-neuve-invite':
    case 'salon-retrouvee-sans-elle-invite':
    case 'salon-retrouvee-sans-elle': {
      const base = scenarioState('salon-sauvegarde-retrouvee');
      const note = base.salon?.saveNote;
      if (base.salon === null || note?.kind !== 'found') return base;
      return {
        ...base,
        salon: {
          ...base.salon,
          role: name.endsWith('-invite') ? 'guest' : 'host',
          hostChooses: name.endsWith('-invite') && !name.includes('-doute'),
          saveChoice: name.includes('-neuve') ? 'new' : 'continue',
          saveNote: name.startsWith('salon-retrouvee-sans-elle')
            ? {
                ...withoutRank(note),
                where: name.endsWith('-invite') ? 'there' : 'here',
                missing: {
                  cause: 'transfer',
                  label: 'Aubrune, jour 45, 23 h 05',
                  writtenAt: Date.now() - 40_000_000,
                  rank: 'ahead',
                },
              }
            : name.startsWith('salon-sauvegarde-horloge')
              ? {
                  ...withoutRank(note),
                  where: name.endsWith('-invite') ? 'there' : 'here',
                  writtenAt: note.currentAt - 86_400_000,
                  doubt: 'clock',
                }
              : {
                  ...withoutRank(note),
                  where: name.endsWith('-invite') ? 'there' : 'here',
                  label: '',
                  progress: null,
                  doubt: 'date',
                },
        },
      };
    }
    case 'reglages-non-lus':
      return {
        ...BASE,
        match: { ...MATCH, settingsUnread: true, saveBand: 'settings-unread' },
      };
    case 'pause-reglages-non-lus':
      return {
        ...BASE,
        match: {
          ...MATCH,
          phase: 'paused',
          pausedBy: { self: true, peer: false },
          settingsUnread: true,
        },
      };
    case 'salon-retrouvee-comparaison': {
      const base = scenarioState('salon-sauvegarde-retrouvee');
      return base.salon === null ? base : { ...base, salon: { ...base.salon, saveSyncing: true } };
    }
    case 'salon-disque-muet':
      return { ...BASE, salon: { ...SALON, saveNote: { kind: 'stuck', where: 'here' } } };
    case 'fin-perdue':
      return {
        ...BASE,
        notice: {
          kind: 'unsaved-end',
          gameName: GAME.name,
          how: 'failed',
          found: false,
          where: 'here',
          cause: 'stuck',
          lastSavedAt: TROUBLE.lastSavedAt,
        },
      };
    case 'fin-perdue-en-face':
      return {
        ...BASE,
        notice: {
          kind: 'unsaved-end',
          gameName: GAME.name,
          how: 'failed',
          found: false,
          where: 'there',
          cause: 'disk-full',
          lastSavedAt: null,
        },
      };
    case 'arret-brutal':
      return {
        ...BASE,
        notice: {
          kind: 'unsaved-end',
          gameName: GAME.name,
          how: 'sudden',
          found: false,
          where: 'here',
          cause: null,
          lastSavedAt: TROUBLE.lastSavedAt,
        },
      };
    case 'hote-disparu':
      return {
        ...BASE,
        notice: {
          kind: 'unsaved-end',
          gameName: GAME.name,
          how: 'unconfirmed',
          found: false,
          where: 'there',
          cause: null,
          lastSavedAt: null,
        },
      };
    case 'salon-disque-muet-invite':
      return {
        ...BASE,
        salon: { ...SALON, role: 'guest', saveNote: { kind: 'stuck', where: 'there' } },
      };
    case 'fin-en-cours':
    case 'fin-sans-sauvegarde': {
      const base = scenarioState('fin');
      if (base.end === null) return base;
      const fate = name === 'fin-en-cours' ? 'pending' : 'lost';
      return { ...base, end: { ...base.end, saved: false, fate } };
    }
    case 'arret-non-enregistre':
      return {
        ...BASE,
        salon: SALON,
        notice: {
          kind: 'game-crashed',
          gameName: GAME.name,
          where: 'self',
          fate: 'lost',
          saveTrouble: { ...TROUBLE, what: 'host' },
          lastSavedAt: TROUBLE.lastSavedAt,
        },
      };
    case 'quitter-disque-muet':
    case 'pause-disque-muet':
      return {
        ...BASE,
        match: {
          ...MATCH,
          phase: 'paused',
          pausedBy: { self: true, peer: false },
          saveTrouble: { ...TROUBLE, cause: 'stuck' },
        },
        quitConfirm: name === 'quitter-disque-muet',
      };
    case 'fermeture-disque-muet':
      return { ...BASE, closing: true, closingTrouble: { ...TROUBLE, cause: 'stuck' } };
    case 'salon-copie-echouee':
      return { ...BASE, salon: { ...SALON, peerCopy: 'failed' } };
    case 'partie-refusee-chez-hote':
      return { ...BASE, notice: { kind: 'peer-save-refused', gameName: GAME.name, stuck: false } };
    case 'fermeture':
      return { ...BASE, match: MATCH, closing: true };
    case 'salon-historique':
      return {
        ...BASE,
        salon: {
          ...SALON,
          fullHistory: Array.from({ length: 5 }, () => SALON.history)
            .flat()
            .map((item, index) => ({
              ...item,
              matchId: `seance-${String(index)}`,
              endedAt: Date.now() - (index + 1) * 86_400_000,
            })),
        },
      };
    case 'sauvegarde-refusee':
      return {
        ...BASE,
        salon: SALON,
        notice: {
          kind: 'save-refused',
          gameName: GAME.name,
          message: 'Cette sauvegarde est abîmée et ne peut pas être lue.',
        },
      };
    case 'arret':
      return {
        ...BASE,
        salon: SALON,
        notice: {
          kind: 'game-crashed',
          gameName: GAME.name,
          where: 'peer',
          fate: 'lost',
          saveTrouble: null,
          lastSavedAt: TROUBLE.lastSavedAt,
        },
      };
    case 'quitter':
      return {
        ...BASE,
        match: { ...MATCH, phase: 'paused', pausedBy: { self: true, peer: false } },
        quitConfirm: true,
      };
    case 'nouvelle-version':
      return {
        ...BASE,
        appUpdate: {
          kind: 'download',
          version: '0.4.0',
          summary:
            'Les deux ordinateurs gardent l’historique des séances, et Duo prévient quand une nouvelle version est prête.',
          file: 'Duo-macOS.dmg',
        },
      };
    case null:
    default:
      return BASE;
  }
}

/** Un essai qui regarde une étape la fait durer: le faux pont n'avance alors qu'à sa demande. */
interface HandDriven {
  __fauxPontAPas?: boolean;
  __fauxPontSuite?: () => boolean;
  /** Intention sans clic: le focus reste où il est. */
  __fauxPontInvoquer?: DuoApi['invoke'];
}

/** Scénarios où « Réessayer » suit pas à pas ce que publie la vraie recherche (updater.ts). */
const REAL_RETRY = new Set([
  'recente-en-attente',
  'recente-en-attente-sans-internet',
  'recente-en-attente-echec',
  'invitation-maj-ratee',
  'salon-versions-aboutit',
  'salon-maj-acceptee',
  'salon-maj-acceptee-decompte',
  'bibliotheque-verifiee',
]);

/** Vérification, annonce, téléchargement, installation; un accord donné tient jusqu'à l'installation. */
function realRetry(scenario: string, read: () => AppState, write: (next: AppState) => void): void {
  const version = '1.1.0';
  /** Applique `change` au jeu partout où il se montre. */
  const show = (
    change: (game: GameSummary) => GameSummary,
    updateCheck: AppState['updateCheck'] = { kind: 'ok' },
    salon: Partial<SalonView> = {},
  ): void => {
    const state = read();
    write({
      ...state,
      updateCheck,
      games: state.games.map(change),
      ...(state.invitation === null
        ? {}
        : { invitation: { ...state.invitation, game: change(state.invitation.game) } }),
      ...(state.salon === null
        ? {}
        : { salon: { ...state.salon, ...salon, game: change(state.salon.game) } }),
    });
  };
  const accepted = ({ update }: GameSummary): { readonly playAnyway?: true } =>
    update !== null && 'playAnyway' in update && update.playAnyway ? { playAnyway: true } : {};
  const steps: (() => void)[] = [
    () => {
      show((game) => (game.parkedVersion === undefined ? game : { ...game, returnAsked: true }), {
        kind: 'checking',
      });
    },
  ];
  if (scenario === 'bibliotheque-verifiee')
    steps.push(() => {
      show((game) => game);
    });
  else if (scenario.endsWith('sans-internet'))
    steps.push(() => {
      show((game) => game, { kind: 'unreachable' });
    });
  else {
    steps.push(() => {
      show((game) => ({
        ...game,
        update: accepted(game).playAnyway ? game.update : { kind: 'available', version },
      }));
    });
    for (const progress of [0, 0.2, 0.4, 0.6, 0.8])
      steps.push(() => {
        show((game) => ({
          ...game,
          update: { kind: 'downloading', version, progress, ...accepted(game) },
        }));
      });
    if (scenario.endsWith('echec'))
      steps.push(() => {
        show((game) => ({
          ...game,
          update: { kind: 'failed', version, playAnyway: false, cause: 'download' },
        }));
      });
    else
      steps.push(
        () => {
          show((game) => ({ ...game, update: { kind: 'installing', version } }));
        },
        () => {
          show(() => ({ ...GAME, version, update: { kind: 'done', version } }), undefined, {
            versionGap: null,
          });
        },
      );
  }
  const hand = globalThis as HandDriven;
  if (hand.__fauxPontAPas === true) {
    steps.shift()?.();
    // Faux: plus rien ne reste.
    hand.__fauxPontSuite = () => {
      steps.shift()?.();
      return steps.length > 0;
    };
    return;
  }
  steps.forEach((step, index) => {
    if (index === 0) step();
    else setTimeout(step, index * 120);
  });
}

export function createFakeBridge(scenario: string | null): DuoApi {
  let state = scenarioState(scenario);
  const listeners = new Set<(state: AppState) => void>();
  const update = (next: AppState): void => {
    state = next;
    for (const listener of listeners) listener(state);
  };
  const ok: IntentResult = { ok: true };
  if (scenario === 'salon-comparaison-finie')
    setTimeout(() => {
      if (state.salon !== null)
        update({
          ...state,
          salon: { ...state.salon, saveSyncing: false, peerCopy: 'up-to-date' },
        });
    }, 1500);
  if (scenario === 'salon-partie-arrivee-entre-temps')
    setTimeout(() => {
      if (state.salon !== null) update({ ...state, salon: { ...state.salon, saveNote: null } });
    }, 2500);
  let retries = 0;
  const api: DuoApi = {
    invoke(channel, arg) {
      // Trace lue par les tests d'interface (Chromium seul) pour vérifier les intentions envoyées.
      (globalThis as { __fauxPontIntentions?: string[] }).__fauxPontIntentions ??= [];
      (globalThis as { __fauxPontIntentions?: string[] }).__fauxPontIntentions?.push(channel);
      (globalThis as { __fauxPontArguments?: unknown[] }).__fauxPontArguments ??= [];
      (globalThis as { __fauxPontArguments?: unknown[] }).__fauxPontArguments?.push(arg);
      switch (channel) {
        case 'update:retry':
          if (scenario !== null && REAL_RETRY.has(scenario))
            realRetry(scenario, () => state, update);
          // Premier essai raté, second réussi: ce qu'un joueur voit défiler sur la carte.
          if (scenario === 'jeu-abime-retenu' && state.brokenGames?.[0] !== undefined) {
            const game = state.brokenGames[0];
            retries += 1;
            const done = retries > 1;
            update({ ...state, brokenGames: [{ ...game, state: 'mending' }] });
            setTimeout(() => {
              if (!done) update({ ...state, brokenGames: [game] });
              else
                update({
                  ...state,
                  brokenGames: [],
                  games: [GAME],
                  updateCheck: { kind: 'checking' },
                });
            }, 400);
            if (done)
              setTimeout(() => {
                update({ ...state, updateCheck: { kind: 'ok' } });
              }, 800);
          }
          break;
        case 'update:play-anyway':
          if (state.invitation?.game.update?.kind === 'failed')
            update({
              ...state,
              invitation: {
                ...state.invitation,
                game: {
                  ...state.invitation.game,
                  update: { ...state.invitation.game.update, playAnyway: true },
                },
              },
            });
          break;
        case 'profile:save':
          update({ ...state, profile: arg as AppState['profile'] });
          break;
        case 'setup:network-accept':
          update({ ...state, setup: { ...state.setup, networkAccepted: true } });
          break;
        case 'setup:complete':
          update({ ...state, setup: { ...state.setup, done: true } });
          break;
        case 'salon:open':
          update({ ...state, salon: { ...SALON, peerSeat: 'waiting', peerReady: false } });
          break;
        case 'salon:close':
        case 'salon:leave':
          update({ ...state, salon: null });
          break;
        case 'salon:join':
          update({
            ...state,
            invitation: null,
            salon: { ...SALON, role: 'guest', selfReady: true, peerReady: false },
          });
          break;
        case 'salon:save-choice':
          if (state.salon !== null)
            update({
              ...state,
              salon: { ...state.salon, saveChoice: (arg as { choice: 'continue' | 'new' }).choice },
            });
          break;
        case 'salon:retry-saves':
          break;
        case 'salon:choose-save':
          if (state.salon?.saveNote?.kind === 'choice') {
            const kept = state.salon.saveNote[(arg as { keep: 'here' | 'there' }).keep];
            update({
              ...state,
              salon: {
                ...state.salon,
                save: { label: kept.label, writtenAt: kept.writtenAt ?? 0 },
                saveNote: null,
                peerCopy: 'up-to-date',
              },
            });
          }
          break;
        case 'salon:await-older':
          if (state.salon?.saveNote?.kind === 'unreceived')
            update({
              ...state,
              salon: { ...state.salon, saveNote: { ...state.salon.saveNote, accepted: false } },
            });
          break;
        case 'salon:accept-older':
          if (state.salon?.saveNote?.kind === 'unreceived')
            update({
              ...state,
              salon: { ...state.salon, saveNote: { ...state.salon.saveNote, accepted: true } },
            });
          break;
        case 'salon:history':
          if (state.salon !== null)
            update({
              ...state,
              salon: {
                ...state.salon,
                fullHistory: (arg as { open: boolean }).open ? state.salon.history : null,
              },
            });
          break;
        case 'salon:restore-save':
          break;
        case 'pairing:accept':
          if (state.pairing !== null)
            update({ ...state, pairing: { ...state.pairing, accepted: true } });
          break;
        case 'toast:dismiss':
          update({ ...state, toasts: [] });
          break;
        case 'pairing:refuse':
          update({
            ...state,
            pairing: null,
            toasts: [{ id: 1, kind: 'pairing-refused', name: 'Sacha' }],
          });
          break;
        case 'pairing:later':
        case 'pairing:open':
          if (state.pairing !== null)
            update({ ...state, pairing: { ...state.pairing, open: channel === 'pairing:open' } });
          break;
        case 'salon:keep-save':
          if (state.salon !== null) update({ ...state, salon: { ...state.salon, saveNote: null } });
          break;
        case 'salon:ready':
          if (state.salon !== null)
            update({
              ...state,
              salon: {
                ...state.salon,
                selfReady: (arg as { ready: boolean }).ready,
                ...((arg as { ready: boolean }).ready ? {} : { countdownEndsAt: null }),
              },
            });
          break;
        case 'end:dismiss':
          update({ ...state, end: null });
          break;
        case 'match:panel-close':
          if (state.match !== null)
            update({ ...state, match: { ...state.match, localPanel: null } });
          break;
        case 'notice:dismiss':
          update({ ...state, notice: null });
          break;
        case 'app:quit-cancel':
          update({ ...state, quitConfirm: false });
          break;
        case 'settings:update':
        case 'match:pause':
        case 'match:resume':
        case 'match:stop':
        case 'app:quit-confirm':
        case 'window:set-fullscreen':
          update({ ...state, fullscreen: (arg as { fullscreen: boolean }).fullscreen });
          break;
        case 'window:toggle-fullscreen':
        case 'library:install-older':
          update({ ...state, notice: null });
          break;
        case 'library:install-file':
        case 'library:opened':
        case 'app-update:download':
          break;
        case 'app-update:later':
          update({ ...state, appUpdate: null });
          break;
      }
      return Promise.resolve(ok);
    },
    getState() {
      return Promise.resolve(state);
    },
    onState(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  (globalThis as HandDriven).__fauxPontInvoquer = (channel, arg) => api.invoke(channel, arg);
  return api;
}
