import { SPECIAL_TITLE_MAX } from '@/types/diary.types';
import { Flourish, GiltStar } from '@/components/diary/Ornaments';

interface SpecialMarkProps {
  special: boolean;
  title: string;
  /** Absent on pictures of a page (turning leaf, cover): the mark is shown, not offered. */
  onChange?: (change: { isSpecialMemory?: boolean; specialTitle?: string }) => void;
}

/**
 * The rule under a page's date, whose centre is a small star. Pressing the star stamps the day
 * in gold leaf as a special memory; a line beneath takes an optional name for it, written in
 * gilt ink. Pressing the gilt star again lifts the mark (the name is kept in case it returns).
 */
export function SpecialMark({ special, title, onChange }: SpecialMarkProps) {
  const star = <GiltStar className="special-mark__star" />;
  return (
    <div className={`special-mark${special ? ' special-mark--on' : ''}`}>
      <div className="special-mark__rule">
        <Flourish bare className="diary-page__rule" />
        {onChange ? (
          <button
            type="button"
            className="special-mark__toggle"
            aria-pressed={special}
            aria-label={special ? 'Special memory. Press to unmark this day' : 'Mark this day as a special memory'}
            title={special ? 'A special memory (press to unmark)' : 'Mark as a special memory'}
            onClick={() => onChange({ isSpecialMemory: !special })}
          >
            {star}
          </button>
        ) : (
          <span className="special-mark__toggle" aria-hidden>
            {star}
          </span>
        )}
      </div>
      {special &&
        (onChange ? (
          <input
            className="special-mark__title"
            value={title}
            maxLength={SPECIAL_TITLE_MAX}
            placeholder="Name this memory…"
            aria-label="Name of this special memory"
            spellCheck
            onChange={(event) => onChange({ specialTitle: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Escape' || event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
          />
        ) : (
          <p className="special-mark__title">{title}</p>
        ))}
    </div>
  );
}
