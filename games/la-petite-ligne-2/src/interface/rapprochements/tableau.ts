/**
 * Le Tableau: les papiers reliés par des ficelles, un dossier par page. Le même dessin sert à
 * l'écran des pupitres et à l'onglet « Enquête » du carnet.
 */
import type { BoardPage, ThreadEnd, ThreadView } from '../../simulation/rapprochements/lecture';
import { ARCHIVE_TEXTS as T } from './textes';
import { escapeHtml } from './papier';
import './tableau.css';

function endHtml(end: ThreadEnd): string {
  const text =
    end.text === null ? `<em>${escapeHtml(T.absent)}</em>` : `<b>${escapeHtml(end.text)}</b>`;
  return `<span class="lpl-fil__papier ${end.look}"><small>${escapeHtml(end.title)}</small>${text}</span>`;
}

export function threadHtml(thread: ThreadView, withFact = true): string {
  const fact = withFact ? `<p class="lpl-fil__fait">${escapeHtml(thread.fact)}</p>` : '';
  return `<div class="lpl-fil ${thread.relation}">
    ${endHtml(thread.ends[0])}
    <span class="lpl-fil__ficelle"><svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6C30 24 70 24 100 6"/></svg><i>${escapeHtml(T.relations[thread.relation].verb)}</i></span>
    ${endHtml(thread.ends[1])}
    ${fact}
  </div>`;
}

export function conclusionHtml(page: BoardPage): string {
  const lines = page.conclusion.map((c) => `<p>${escapeHtml(c)}</p>`).join('');
  return lines === '' ? '' : `<div class="lpl-tableau__conclusion">${lines}</div>`;
}

export function boardPageHtml(page: BoardPage, withEnd = true): string {
  const threads =
    page.threads.length === 0
      ? `<p class="lpl-tableau__vide">${escapeHtml(T.boardEmpty)}</p>`
      : page.threads.map((t) => threadHtml(t)).join('');
  return `<section class="lpl-tableau__page">
    <h2>${escapeHtml(page.title)} <small>${String(page.threads.length)}/${String(page.total)}</small></h2>
    <p class="lpl-tableau__question">${escapeHtml(page.question)}</p>
    <div class="lpl-tableau__fils">${threads}</div>
    ${withEnd ? conclusionHtml(page) : ''}
  </section>`;
}
