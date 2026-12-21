import { memo, useRef, useState, type ReactNode } from 'react';
import { DiaryEditor } from '@/components/editor/DiaryEditor';
import { InkBottle, InkSelector } from '@/components/editor/InkSelector';
import { MoodSelector } from '@/components/editor/MoodSelector';
import { SaveStatus } from '@/components/editor/SaveStatus';
import { inkCss, inkLabel } from '@/components/editor/inks';
import { DatePicker } from '@/components/navigation/DatePicker';
import type { PageState } from '@/hooks/useDiary';
import type { DiaryDate, EntryDraft, InkColor } from '@/types/diary.types';
import { dayNumber, dayOfYear } from '@/utils/date.utils';
import { formatDiaryDateParts, formatDiaryHeading } from '@/utils/formatting.utils';
import { Fleuron, Flourish } from './Ornaments';
import { PageLines } from './PageLines';

export type PageSide = 'left' | 'right';

/** What a page the reader can write on needs from the diary. Absent = a picture of a page. */
export interface PageActions {
  today: DiaryDate;
  edit: (date: DiaryDate, change: Partial<EntryDraft>) => void;
  /** The reader put the pen to this page (moves the bookmark here). */
  focus: (date: DiaryDate) => void;
  retrySave: (date: DiaryDate) => void;
  reload: (date: DiaryDate) => void;
  /** Turn to the spread holding this date (the almanac). */
  pick: (date: DiaryDate) => void;
  /** Whether a date has writing as far as the open pages know (undefined = ask the database). */
  hasWriting: (date: DiaryDate) => boolean | undefined;
}

interface DiaryPageProps {
  date: DiaryDate;
  side: PageSide;
  /** The page's entry. Undefined until it has been requested. */
  page: PageState | undefined;
  /** Makes the page writable. Leave out for copies of a page (the turning leaf, the cover). */
  actions?: PageActions;
  /** The pen for a page whose entry has not arrived yet. */
  fallbackInk?: InkColor;
  /** Interactive overlays (e.g. the turn corner) laid on top of the paper. */
  children?: ReactNode;
}

type Slip = 'mood' | 'ink' | 'date' | null;

const PLACEHOLDERS = ['Dear diary…', 'Today I…', 'What stayed with me today…', 'A few lines for today…'] as const;

/**
 * One parchment page for one day: a dated header with its ink and mood seal, the ruled writing
 * area, and a footer with the day of the year (and, while writing, whether it is saved).
 * The side decides which edge is the gutter (shading curves into it).
 */
export const DiaryPage = memo(function DiaryPage({ date, side, page, actions, fallbackInk = 'classic-black', children }: DiaryPageProps) {
  const [slip, setSlip] = useState<Slip>(null);
  const dateButton = useRef<HTMLButtonElement>(null);
  const { weekday, dayOfMonth, year } = formatDiaryDateParts(date);
  const day = dayNumber(date);
  const stained = day % 5 === 2;

  const future = actions ? date > actions.today : false;
  const writable = Boolean(actions) && !future && page?.load === 'ready';
  const draft = page?.draft;
  const ink = draft?.inkColor ?? fallbackInk;
  const mood = draft?.mood ?? null;

  const headingText = (
    <>
      <span className="diary-page__weekday">{weekday}</span>
      <span className="diary-page__date">{dayOfMonth}</span>
      <span className="diary-page__year">{year}</span>
    </>
  );

  return (
    <article
      className={`diary-page parchment diary-page--${side}${stained ? ' diary-page--stained' : ''}`}
      aria-label={formatDiaryHeading(date)}
      data-date={date}
    >
      <header className="diary-page__header">
        <h2 className="diary-page__heading">
          {actions ? (
            <button
              ref={dateButton}
              type="button"
              className="diary-page__date-button"
              aria-haspopup="dialog"
              aria-expanded={slip === 'date'}
              aria-label={`${formatDiaryHeading(date)}. Choose another day`}
              title="Choose another day"
              onClick={() => setSlip(slip === 'date' ? null : 'date')}
            >
              {headingText}
            </button>
          ) : (
            headingText
          )}
        </h2>

        {!future && (
          <div className="diary-page__marks">
            {writable && actions ? (
              <>
                <InkSelector
                  ink={ink}
                  side={side}
                  open={slip === 'ink'}
                  onOpenChange={(open) => setSlip(open ? 'ink' : null)}
                  onChange={(inkColor) => actions.edit(date, { inkColor })}
                />
                <MoodSelector
                  mood={mood}
                  editable
                  side={side}
                  open={slip === 'mood'}
                  onOpenChange={(open) => setSlip(open ? 'mood' : null)}
                  onChange={(next) => actions.edit(date, { mood: next })}
                />
              </>
            ) : (
              <>
                <span className="ink" title={inkLabel(ink)}>
                  <InkBottle color={inkCss(ink)} className="ink__bottle" />
                </span>
                <MoodSelector mood={mood} editable={false} side={side} open={false} onOpenChange={noop} onChange={noop} />
              </>
            )}
          </div>
        )}
      </header>
      <Flourish className="diary-page__rule" />

      <div className="writing-area">
        {actions && !future && page?.load !== 'error' ? (
          <DiaryEditor
            value={draft?.content ?? ''}
            ink={ink}
            ready={writable}
            label={`Write for ${formatDiaryHeading(date)}`}
            placeholder={PLACEHOLDERS[day % PLACEHOLDERS.length] ?? PLACEHOLDERS[0]}
            onChange={(content) => actions.edit(date, { content })}
            onFocus={() => {
              setSlip(null);
              actions.focus(date);
            }}
          />
        ) : (
          <PageLines content={draft?.content ?? ''} ink={ink} />
        )}
        {future && <p className="writing-area__note">This day is still to come.</p>}
        {actions && page?.load === 'error' && (
          <p className="writing-area__note">
            This page could not be read.{' '}
            <button type="button" className="slip__quiet-action" onClick={() => actions.reload(date)}>
              Try again
            </button>
          </p>
        )}
      </div>

      <footer className="diary-page__footer">
        <Fleuron />
        <span>Day {dayOfYear(date)}</span>
        <Fleuron />
        {actions && page && <SaveStatus status={page.save} onRetry={() => actions.retrySave(date)} />}
      </footer>

      {actions && slip === 'date' && (
        <DatePicker
          selected={date}
          today={actions.today}
          hasWriting={actions.hasWriting}
          anchorRef={dateButton}
          side={side}
          onClose={() => setSlip(null)}
          onPick={(picked) => {
            setSlip(null);
            actions.pick(picked);
          }}
        />
      )}
      {children}
    </article>
  );
});

function noop() {}

