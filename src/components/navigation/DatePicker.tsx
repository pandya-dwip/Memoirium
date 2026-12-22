import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PageSlip } from '@/components/common/PageSlip';
import { GiltStar } from '@/components/diary/Ornaments';
import { useMonthMarks } from '@/hooks/useMonthMarks';
import type { DiaryDate } from '@/types/diary.types';
import { addDays, fromDiaryDate, monthGrid } from '@/utils/date.utils';
import { formatMonthTitle } from '@/utils/formatting.utils';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

interface DatePickerProps {
  /** The date whose heading opened the almanac: shown as the current day. */
  selected: DiaryDate;
  today: DiaryDate;
  /**
   * What the open pages know about a date (drafts not yet saved included).
   * `undefined` = not known here, ask the database.
   */
  marks: (date: DiaryDate) => DayMarks | undefined;
  anchorRef: RefObject<HTMLElement | null>;
  side: 'left' | 'right';
  onPick: (date: DiaryDate) => void;
  onClose: () => void;
}

/** A day's marks in the almanac: a dot of ink for writing, a gilt star for a special memory. */
export interface DayMarks {
  written: boolean;
  special: boolean;
}

interface Month {
  year: number;
  month: number;
}

const monthOf = (date: DiaryDate): Month => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) });
const shiftMonth = ({ year, month }: Month, by: number): Month => {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};
const sameMonth = (a: Month, b: Month) => a.year === b.year && a.month === b.month;

/** Moves a date by whole months, keeping the day where the target month allows it. */
function addMonths(date: DiaryDate, by: number): DiaryDate {
  const { year, month } = shiftMonth(monthOf(date), by);
  const day = Math.min(Number(date.slice(8, 10)), new Date(year, month, 0).getDate());
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * The almanac: a small calendar slip tucked into the diary. Dates with writing carry a dot of
 * ink; days still to come are shown but cannot be chosen. Choosing a date turns the book to its
 * spread. Opening a date never writes anything: an entry exists only once something is written.
 *
 * Keyboard: arrows move by day/week, PageUp/PageDown by month, Home/End to the week's ends,
 * Enter or Space chooses, Esc closes.
 */
export function DatePicker({ selected, today, marks, anchorRef, side, onPick, onClose }: DatePickerProps) {
  const [focused, setFocused] = useState<DiaryDate>(selected > today ? today : selected);
  const [shown, setShown] = useState<Month>(() => monthOf(focused));
  const stored = useMonthMarks(shown.year, shown.month);
  const grid = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  const cells = monthGrid(shown.year, shown.month);
  const atLatestMonth = sameMonth(shown, monthOf(today));

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focused}"]`)?.focus();
  }, [focused, shown]);

  const focusDate = (date: DiaryDate) => {
    const target = date > today ? today : date;
    moveFocus.current = true;
    setFocused(target);
    if (!sameMonth(monthOf(target), shown)) setShown(monthOf(target));
  };

  const showMonth = (by: number) => {
    const next = shiftMonth(shown, by);
    if (by > 0 && sameMonth(shown, monthOf(today))) return;
    setShown(next);
    // Keep the roving focus inside the month on display.
    const target = addMonths(focused, by);
    setFocused(target > today ? today : target);
  };

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, () => DiaryDate> = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      PageUp: () => addMonths(focused, -1),
      PageDown: () => addMonths(focused, 1),
      Home: () => addDays(focused, -((fromDiaryDate(focused).getDay() + 6) % 7)),
      End: () => addDays(focused, 6 - ((fromDiaryDate(focused).getDay() + 6) % 7)),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    event.stopPropagation();
    focusDate(move());
  };

  const marksOf = (date: DiaryDate): DayMarks =>
    marks(date) ?? { written: stored?.written.has(date) ?? false, special: stored?.special.has(date) ?? false };

  return (
    <PageSlip label="Choose a day" className={`slip--almanac slip--${side}`} anchorRef={anchorRef} onClose={onClose}>
      <div className="almanac__head">
        <button type="button" className="almanac__nav" aria-label="Previous month" onClick={() => showMonth(-1)}>
          <ChevronLeft aria-hidden strokeWidth={1.6} />
        </button>
        <p className="almanac__title" aria-live="polite">
          {formatMonthTitle(shown.year, shown.month)}
        </p>
        <button
          type="button"
          className="almanac__nav"
          aria-label="Next month"
          disabled={atLatestMonth}
          onClick={() => showMonth(1)}
        >
          <ChevronRight aria-hidden strokeWidth={1.6} />
        </button>
      </div>

      <div className="almanac__weekdays" aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>

      <div ref={grid} className="almanac__grid" role="grid" aria-label={formatMonthTitle(shown.year, shown.month)} onKeyDown={onGridKey}>
        {chunk(cells, 7).map((week, w) => (
          <div key={w} role="row" className="almanac__week">
            {week.map((date, d) =>
              date === null ? (
                <span key={d} role="gridcell" className="almanac__blank" />
              ) : (
                <span key={date} role="gridcell" aria-selected={date === selected}>
                  <DayButton
                    date={date}
                    today={today}
                    selected={selected}
                    focused={focused}
                    marks={marksOf(date)}
                    onPick={onPick}
                    onFocus={setFocused}
                  />
                </span>
              ),
            )}
          </div>
        ))}
      </div>

      <div className="almanac__foot">
        <span className="almanac__legend">
          <span className="almanac__dot" aria-hidden /> written
          <GiltStar className="almanac__legend-star" /> special
        </span>
        <button type="button" className="slip__quiet-action" onClick={() => onPick(today)}>
          Today
        </button>
      </div>
    </PageSlip>
  );
}

interface DayButtonProps {
  date: DiaryDate;
  today: DiaryDate;
  selected: DiaryDate;
  focused: DiaryDate;
  marks: DayMarks;
  onPick: (date: DiaryDate) => void;
  onFocus: (date: DiaryDate) => void;
}

function DayButton({ date, today, selected, focused, marks, onPick, onFocus }: DayButtonProps) {
  const notes = [marks.special && 'special memory', marks.written && !marks.special && 'written', date === today && 'today'].filter(Boolean);
  return (
    <button
      type="button"
      className="almanac__day"
      data-date={date}
      data-today={date === today || undefined}
      data-selected={date === selected || undefined}
      data-written={marks.written || undefined}
      data-special={marks.special || undefined}
      data-autofocus={date === focused ? '' : undefined}
      tabIndex={date === focused ? 0 : -1}
      disabled={date > today}
      // "Tuesday 1 December 2026": the visible numeral is a word of the name (WCAG 2.5.3), so voice control can say "click 1".
      aria-label={[fromDiaryDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }), ...notes].join(', ')}
      onClick={() => onPick(date)}
      onFocus={() => onFocus(date)}
    >
      {Number(date.slice(8, 10))}
      {marks.special && <GiltStar className="almanac__star" />}
    </button>
  );
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
