import { memo, type ReactNode } from 'react';
import { formatDiaryDateParts } from '@/utils/formatting.utils';
import { Fleuron, Flourish } from './Ornaments';
import { PageLines } from './PageLines';
import type { DiaryPageContent } from './sample-pages';

export type PageSide = 'left' | 'right';

interface DiaryPageProps {
  page: DiaryPageContent;
  side: PageSide;
  /** Interactive overlays (e.g. the turn corner) laid on top of the paper. */
  children?: ReactNode;
}

/**
 * One parchment page: dated header with room for a mood seal, ruled writing area, and a
 * numbered footer. The side decides which edge is the gutter (shading curves into it).
 */
export const DiaryPage = memo(function DiaryPage({ page, side, children }: DiaryPageProps) {
  const { weekday, dayOfMonth, year } = formatDiaryDateParts(page.date);
  const stained = page.pageNumber % 5 === 2;

  return (
    <article
      className={`diary-page parchment diary-page--${side}${stained ? ' diary-page--stained' : ''}`}
      aria-label={`Page ${page.pageNumber}: ${weekday}, ${dayOfMonth}, ${year}`}
    >
      <header className="diary-page__header">
        <div>
          <p className="diary-page__weekday">{weekday}</p>
          <h2 className="diary-page__date">{dayOfMonth}</h2>
          <p className="diary-page__year">{year}</p>
        </div>
        <div className="diary-page__mood-seal" aria-hidden />
      </header>
      <Flourish className="diary-page__rule" />
      <PageLines lines={page.lines} />
      <footer className="diary-page__footer">
        <Fleuron />
        <span>{page.pageNumber}</span>
        <Fleuron />
      </footer>
      {children}
    </article>
  );
});
