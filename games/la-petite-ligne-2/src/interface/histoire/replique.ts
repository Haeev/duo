/**
 * Le bandeau des répliques (`bandeau.ts`) est dans un lot à part (`charge.ts`), chargé dès qu'une
 * scène commence. Le temps qu'il arrive (quelques images), il retient déjà la marche et la touche
 * d'action, comme le ferait le bandeau: un Espace ne mange pas le plat en main. Pas plus longtemps
 * que `loadHoldMs`: un lot perdu ne fige personne, et le joueur lit pourquoi rien ne s'affiche.
 */
import { el } from '../dom';
import { paginate, Typewriter } from '../modeles';
import { portraitMarkup, silhouettePortraitMarkup } from '../portrait';
import type { SceneBandTools, SceneLine, SceneLineOptions } from './bandeau';
import { screensLot, type ScreensLot } from './charge';
import { sceneScreenModel, type SceneScreenModel } from './modele';
import { HISTOIRE_SETTINGS } from './reglages';
import { LOST_TEXT } from './textes-secours';
// La feuille reste au démarrage: elle habille aussi les options de dialogue impossibles.
import './histoire.css';

export function createSceneLine(
  options: SceneLineOptions,
  lot: ScreensLot = screensLot,
): SceneLine {
  let band: SceneLine | null = null;
  /** Première image de la scène sans bandeau (ms), `null`: aucune scène. */
  let waitingSince: number | null = null;
  let clock = 0;
  let notice: HTMLElement | null = null;
  let model: SceneScreenModel | null = null;
  const tools: SceneBandTools = {
    read: (world, me) => sceneScreenModel(world, options.content, me),
    paginate,
    Typewriter,
    portrait: portraitMarkup,
    silhouette: silhouettePortraitMarkup,
  };

  /** Une réplique à lire ou l'écran noir, que le bandeau retiendrait. */
  function holding(): boolean {
    if (model === null || waitingSince === null || options.busy()) return false;
    if (clock - waitingSince >= HISTOIRE_SETTINGS.loadHoldMs) return false;
    return model.fade === 'black' || (model.line !== null && model.line.audience !== 'other');
  }

  function tellLost(told: boolean): void {
    if (told && notice === null) {
      notice = el('p', { class: 'scene-lost', role: 'status', text: LOST_TEXT });
      options.root.append(notice);
    } else if (!told && notice !== null) {
      notice.remove();
      notice = null;
    }
  }

  return {
    frame(world, me, now, dtMs) {
      if (band === null) {
        clock = now;
        model = tools.read(world, me);
        if (model === null) waitingSince = null;
        else {
          waitingSince ??= now;
          lot.load();
          band = lot.get()?.createSceneBand(options, tools) ?? null;
        }
        tellLost(band === null && model !== null && lot.lost());
      }
      band?.frame(world, me, now, dtMs);
    },
    key(code, now) {
      if (band !== null) return band.key(code, now);
      return holding() && (code === 'Space' || code === 'Enter');
    },
    capturing: () => band?.capturing() ?? holding(),
    hidesPrompt: () => band?.hidesPrompt() ?? (model !== null && model.kind !== 'await'),
    inScene: () => band?.inScene() ?? model !== null,
    dispose() {
      tellLost(false);
      band?.dispose();
    },
  };
}
