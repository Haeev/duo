// Historique et score cumulé d'un jeu dans le salon (F08, F09, ADR 0030): le cumul des séances,
// les trois dernières, et une fenêtre pour toutes les autres.
import type { JSX } from 'preact';
import type { HistoryItemView, SalonView, ScoreView } from '../../shared/state';
import { send } from '../bridge';
import { percent, playedMinutes, t, when } from '../textes';
import { Dialog } from '../ui/components';

/** « Aujourd'hui à 21 h 40 » en début de ligne (UX 5.4). */
function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Total({ total, session }: { total: ScoreView; session: boolean }): JSX.Element {
  const texts = t.score;
  return (
    <div class="score" data-testid="salon-score">
      <h2 class="surtitre">{texts.titre(session)}</h2>
      <p>
        <span class="libelle">{texts.parties(total.sessions, session)}</span>
        {total.sessions > 0 && (
          <span class="texte-second"> · {texts.ensemble(playedMinutes(total.durationMs))}</span>
        )}
      </p>
      {total.versus !== null && (
        <p class="petit">
          {texts.affrontement(total.versus.won, total.versus.lost, total.versus.draw)}
        </p>
      )}
      {total.stats.length > 0 && (
        <dl class="historique-stats">
          {total.stats.map((stat) => (
            <div key={stat.label} class="historique-stat">
              <dt class="petit texte-second">{stat.label}</dt>
              <dd class="libelle">{texts.nombre(stat.value)}</dd>
            </div>
          ))}
        </dl>
      )}
      {total.elsewhere > 0 && (
        <p class="petit texte-second" data-testid="score-ailleurs">
          {texts.ailleurs(total.elsewhere, session)}
        </p>
      )}
      {total.ignored > 0 && (
        <p class="petit texte-second" data-testid="score-non-comptees">
          {texts.nonComptees(total.ignored, session, total.minMinutes)}
        </p>
      )}
    </div>
  );
}

function Entry({ item }: { item: HistoryItemView }): JSX.Element {
  const texts = t.salon.historique;
  const result = texts.resultat[item.result];
  return (
    <li class="historique-entree" data-testid="historique-entree">
      <p class="petit">
        <span class="libelle">{capitalized(when(item.endedAt))}</span>
        <span class="texte-second"> · {playedMinutes(item.durationMs)}</span>
        {result !== '' && <span class="texte-second"> · {result}</span>}
        {item.elsewhere && <span class="texte-second"> · {texts.ailleurs}</span>}
      </p>
      {item.progress !== null && (
        <p class="petit texte-second">{texts.avancement(percent(item.progress))}</p>
      )}
      {item.stats.length > 0 && (
        <dl class="historique-stats">
          {item.stats.map((stat) => (
            <div key={stat.label} class="historique-stat">
              <dt class="petit texte-second">{stat.label}</dt>
              <dd class="libelle">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

export function HistoryBlock({ salon }: { salon: SalonView }): JSX.Element {
  const session = salon.game.play === 'session';
  const texts = t.salon.historique;
  const { total, history } = salon;
  const count = total === null ? 0 : total.sessions + total.ignored;
  return (
    <>
      {total !== null && (
        <div class="carte carte-historique">
          <Total total={total} session={session} />
        </div>
      )}
      <div class="carte carte-historique" data-testid="salon-historique">
        <h2 class="surtitre">{texts.titre(session)}</h2>
        {history.length === 0 ? (
          <p class="petit texte-second">{texts.vide(session)}</p>
        ) : (
          <ol class="historique-liste">
            {history.map((item) => (
              <Entry key={item.matchId} item={item} />
            ))}
          </ol>
        )}
        {count > history.length && (
          <button
            type="button"
            class="lien petit"
            data-testid="historique-tout"
            onClick={() => {
              void send('salon:history', { open: true });
            }}
          >
            {t.score.tout(count, session)}
          </button>
        )}
      </div>
    </>
  );
}

export function FullHistoryDialog({
  items,
  salon,
}: {
  items: readonly HistoryItemView[];
  salon: SalonView;
}): JSX.Element {
  return (
    <Dialog
      title={t.score.fenetreTitre(salon.game.name)}
      back={{
        label: t.score.fermer,
        testId: 'historique-fermer',
        onClick: () => {
          void send('salon:history', { open: false });
        },
      }}
    >
      <ol
        class="historique-liste notes-liste"
        data-testid="historique-complet"
        tabIndex={0}
        aria-label={t.score.fenetreTitre(salon.game.name)}
      >
        {items.map((item) => (
          <Entry key={item.matchId} item={item} />
        ))}
      </ol>
    </Dialog>
  );
}
