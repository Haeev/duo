/**
 * Le bandeau des répliques (`bandeau.ts`) est un lot à part, avec les autres écrans de l'histoire:
 * il se charge dès qu'une scène commence. Le temps qu'il arrive (quelques images), le HUD sait déjà
 * qu'une scène se joue; la réplique attend son lecteur, rien ne se perd.
 */
import { paginate, Typewriter } from '../modeles';
import { portraitMarkup, silhouettePortraitMarkup } from '../portrait';
import type { SceneBandTools, SceneLine, SceneLineOptions } from './bandeau';
import { sceneScreenModel, type SceneScreenModel } from './modele';
// La feuille reste au démarrage: elle habille aussi les options de dialogue impossibles.
import './histoire.css';

export function createSceneLine(options: SceneLineOptions): SceneLine {
  let band: SceneLine | null = null;
  let loading = false;
  let disposed = false;
  let model: SceneScreenModel | null = null;
  const tools: SceneBandTools = {
    read: (world, me) => sceneScreenModel(world, options.content, me),
    paginate,
    Typewriter,
    portrait: portraitMarkup,
    silhouette: silhouettePortraitMarkup,
  };

  async function load(): Promise<void> {
    loading = true;
    const { createSceneBand } = await import('./ecrans');
    if (!disposed) band = createSceneBand(options, tools);
  }

  return {
    frame(world, me, now, dtMs) {
      if (band !== null) {
        band.frame(world, me, now, dtMs);
        return;
      }
      model = tools.read(world, me);
      if (model !== null && !loading) void load();
    },
    key: (code, now) => band?.key(code, now) ?? false,
    capturing: () => band?.capturing() ?? false,
    hidesPrompt: () => band?.hidesPrompt() ?? (model !== null && model.kind !== 'await'),
    inScene: () => band?.inScene() ?? model !== null,
    dispose() {
      disposed = true;
      band?.dispose();
    },
  };
}
