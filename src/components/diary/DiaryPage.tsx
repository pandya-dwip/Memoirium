import { memo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Paperclip, X } from 'lucide-react';
import { DiaryEditor } from '@/components/editor/DiaryEditor';
import { InkBottle, InkSelector } from '@/components/editor/InkSelector';
import { MoodSelector } from '@/components/editor/MoodSelector';
import { SaveStatus } from '@/components/editor/SaveStatus';
import { inkCss, inkLabel } from '@/components/editor/inks';
import { PhotoStack } from '@/components/memories/PhotoStack';
import { PhotoViewer } from '@/components/memories/PhotoViewer';
import { SpecialMark } from '@/components/memories/SpecialMark';
import { DatePicker, type DayMarks } from '@/components/navigation/DatePicker';
import { SUPPORTED_PHOTO_TYPES } from '@/services/photos/photo.service';
import type { PageState } from '@/hooks/useDiary';
import type { DiaryDate, EntryDraft, InkColor } from '@/types/diary.types';
import { dayNumber, dayOfYear } from '@/utils/date.utils';
import { formatDiaryDateParts, formatDiaryHeading } from '@/utils/formatting.utils';
import { Fleuron } from './Ornaments';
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
  /** What the open pages know about a date (undefined = ask the database). */
  marks: (date: DiaryDate) => DayMarks | undefined;
  addPhotos: (date: DiaryDate, files: readonly File[]) => void;
  removePhoto: (date: DiaryDate, id: string) => Promise<boolean>;
  dismissPhotoNote: (date: DiaryDate) => void;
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

const ACCEPT = SUPPORTED_PHOTO_TYPES.join(',');

/**
 * One parchment page for one day: a dated header with its ink, paperclip and mood seal; the rule
 * whose star marks a special memory; the ruled writing area with any photographs tucked in at
 * its foot; and a footer with the day of the year (and, while writing, whether it is saved).
 * The side decides which edge is the gutter (shading curves into it).
 */
export const DiaryPage = memo(function DiaryPage({ date, side, page, actions, fallbackInk = 'classic-black', children }: DiaryPageProps) {
  const [slip, setSlip] = useState<Slip>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [dropping, setDropping] = useState(false);
  const dateButton = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { weekday, dayOfMonth, year } = formatDiaryDateParts(date);
  const day = dayNumber(date);
  const stained = day % 5 === 2;

  const future = actions ? date > actions.today : false;
  const writable = Boolean(actions) && !future && page?.load === 'ready';
  const draft = page?.draft;
  const ink = draft?.inkColor ?? fallbackInk;
  const mood = draft?.mood ?? null;
  const special = draft?.isSpecialMemory ?? false;
  const photos = page?.photos ?? [];
  const developing = page?.developing ?? 0;

  const takeFiles = (files: FileList | null) => {
    if (actions && files && files.length > 0) actions.addPhotos(date, [...files]);
  };
  const dropProps = writable
    ? {
        onDragOver: (event: DragEvent) => {
          if (![...event.dataTransfer.types].includes('Files')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          setDropping(true);
        },
        onDragLeave: (event: DragEvent) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
        },
        onDrop: (event: DragEvent) => {
          event.preventDefault();
          setDropping(false);
          takeFiles(event.dataTransfer.files);
        },
      }
    : {};

  const headingText = (
    <>
      <span className="diary-page__weekday">{weekday}</span>{' '}
      <span className="diary-page__date">{dayOfMonth}</span>{' '}
      <span className="diary-page__year">{year}</span>
    </>
  );

  return (
    <article
      className={`diary-page parchment diary-page--${side}${stained ? ' diary-page--stained' : ''}${special ? ' diary-page--special' : ''}`}
      aria-label={formatDiaryHeading(date)}
      data-date={date}
      data-dropping={dropping || undefined}
      {...dropProps}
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
              title="Choose another day"
              onClick={() => setSlip(slip === 'date' ? null : 'date')}
            >
              {headingText}
              <span className="sr-only">. Choose another day</span>
            </button>
          ) : (
            headingText
          )}
        </h2>

        {!future && (
          <div className="diary-page__marks">
            {writable && actions ? (
              <>
                <div className="tools-column">
                  <InkSelector
                    ink={ink}
                    side={side}
                    open={slip === 'ink'}
                    onOpenChange={(open) => setSlip(open ? 'ink' : null)}
                    onChange={(inkColor) => actions.edit(date, { inkColor })}
                  />
                  <button
                    type="button"
                    className="clip__trigger"
                    aria-label="Attach photographs to this day"
                    title="Attach photographs"
                    onClick={() => fileInput.current?.click()}
                  >
                    <Paperclip className="clip__icon" aria-hidden strokeWidth={1.7} />
                  </button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept={ACCEPT}
                    multiple
                    hidden
                    onChange={(event) => {
                      takeFiles(event.target.files);
                      event.target.value = '';
                    }}
                  />
                </div>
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
      {future ? (
        <SpecialMark special={false} title="" />
      ) : (
        <SpecialMark
          special={special}
          title={draft?.specialTitle ?? ''}
          {...(writable && actions ? { onChange: (change: Partial<EntryDraft>) => actions.edit(date, change) } : {})}
        />
      )}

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
        {(photos.length > 0 || developing > 0) && (
          <PhotoStack photos={photos} developing={developing} {...(actions ? { onOpen: (i: number) => setViewing(Math.min(i, photos.length - 1)) } : {})} />
        )}
        {actions && page?.photoNote && (
          <p className="photo-note" role="alert">
            {page.photoNote}
            <button type="button" className="photo-note__dismiss" aria-label="Dismiss this note" onClick={() => actions.dismissPhotoNote(date)}>
              <X aria-hidden strokeWidth={1.6} />
            </button>
          </p>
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
          marks={actions.marks}
          anchorRef={dateButton}
          side={side}
          onClose={() => setSlip(null)}
          onPick={(picked) => {
            setSlip(null);
            actions.pick(picked);
          }}
        />
      )}
      {actions && viewing !== null && photos.length > 0 && (
        <PhotoViewer
          date={date}
          photos={photos}
          index={Math.min(viewing, photos.length - 1)}
          onIndexChange={setViewing}
          onRemove={(id) => actions.removePhoto(date, id)}
          onClose={() => setViewing(null)}
        />
      )}
      {children}
    </article>
  );
});

function noop() {}

