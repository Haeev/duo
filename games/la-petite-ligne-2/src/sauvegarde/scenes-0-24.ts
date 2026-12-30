/**
 * Les scènes dont les temps ont changé de numéro entre la 0.24.0 (format 2) et le format 3. Une scène
 * interrompue garde le numéro de son temps: sans cette table, elle reprendrait plus tôt ou plus tard que
 * ce que les joueurs lisaient. Figé, comme toute migration: ne suit plus les scènes d'après.
 */

/**
 * Par scène d'Aubrune, à la place de l'ancien numéro, le nouveau. C'est celui qui dit la même chose,
 * ou les marches, les plans et les trains ajoutés juste avant lui: celui qui parle arrive, puis parle.
 */
const MOVED: Readonly<Record<string, readonly number[]>> = {
  'l-appel-du-registre': [0, 1, 3, 4, 5, 6, 7, 8],
  'l-autorail-creme': [0, 1, 2, 3, 5, 6, 6, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20, 24],
  'la-cachette-d-emile': [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  'la-coulee': [0, 0, 0, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  'la-main-dans-la-pate': [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  // 8 et 9: la pendule repart désormais AVANT « Tic. Tac. ». Plus loin, elle resterait arrêtée.
  'la-pendule-repart': [0, 1, 4, 5, 6, 7, 8, 9, 10, 10, 12, 19, 19, 21, 24, 25, 26, 27, 29],
  'la-repetition-de-la-fanfare': [0, 0, 3, 4, 5, 6, 7, 8, 9, 10],
  'la-trappe': [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  'le-concert-du-quai': [0, 1, 2, 3, 3, 5, 8, 9, 10, 11, 12, 13, 14, 16],
  'le-geant-pale': [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  'le-train-des-cinq': [0, 5, 6, 7, 9, 11, 13, 15, 16, 18],
  // 3: l'indice à la craie, ajouté avant le levier à choisir.
  'les-leviers': [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  'les-pas-blancs': [0, 1, 2, 4],
};

/**
 * La 0.24.0 disait « train en gare » au début du concert (temps 3) et l'effaçait à la fin. La scène
 * d'aujourd'hui appelle sa rame elle-même et n'y touche plus: il resterait vrai après elle.
 */
const CONCERT = { scene: 'le-concert-du-quai', after: 3, fact: 'aubrune.train.en-gare' } as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Remet la scène interrompue à son temps, reprise à son début (rien de lu, aucun geste en cours).
 * Une scène absente de la table, ou un numéro au-delà de ses temps, ne change pas. Ne modifie pas `data`.
 */
export function moveInterruptedScene(data: Record<string, unknown>): Record<string, unknown> {
  const { common, progress, tick } = data;
  if (!isRecord(common) || !isRecord(common.story) || !isRecord(common.story.scene)) return data;
  const { scene } = common.story;
  if (scene.place !== 'aubrune' || typeof scene.id !== 'string' || typeof scene.beat !== 'number')
    return data;
  const beat = Object.hasOwn(MOVED, scene.id) ? MOVED[scene.id]?.[scene.beat] : undefined;
  if (beat === undefined) return data;
  const run: Record<string, unknown> = {
    ...scene,
    beat,
    since: tick,
    read: [false, false],
    parts: [false, false],
  };
  delete run.readAt;
  delete run.gestures;
  const moved = { ...data, common: { ...common, story: { ...common.story, scene: run } } };
  if (scene.id !== CONCERT.scene || scene.beat <= CONCERT.after) return moved;
  if (!isRecord(progress) || !isRecord(progress.memory)) return moved;
  const memory = {
    ...progress.memory,
    [CONCERT.fact]: { v: false, by: 'duo', day: common.day },
  };
  return { ...moved, progress: { ...progress, memory } };
}
