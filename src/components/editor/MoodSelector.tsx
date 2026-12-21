import { useRef } from 'react';
import type { Mood } from '@/types/mood.types';
import { PageSlip } from '@/components/common/PageSlip';
import { MOOD_DEFINITIONS, moodDefinition } from './moods';

interface MoodSelectorProps {
  mood: Mood | null;
  /** False for read-only pages (a turning leaf, a future day): the seal is shown, not offered. */
  editable: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (mood: Mood | null) => void;
  /** Which side of the page the slip opens toward. */
  side: 'left' | 'right';
}

/**
 * The day's mood, pressed into a small wax seal in the page's outer corner.
 * Empty: a faint outline waiting for a seal. Clicking it offers the twelve seals on a slip.
 */
export function MoodSelector({ mood, editable, open, onOpenChange, onChange, side }: MoodSelectorProps) {
  const anchor = useRef<HTMLButtonElement>(null);
  const current = mood ? moodDefinition(mood) : null;

  const seal = (
    <span className={`mood-seal${current ? ' mood-seal--pressed' : ''}`} aria-hidden>
      {current && <current.Icon className="mood-seal__icon" strokeWidth={1.6} />}
    </span>
  );

  if (!editable) {
    return (
      <div className="mood" title={current?.label}>
        {seal}
        {current && <span className="mood__label">{current.label}</span>}
      </div>
    );
  }

  const choose = (next: Mood | null) => {
    onChange(next);
    onOpenChange(false);
  };

  return (
    <div className="mood">
      <button
        ref={anchor}
        type="button"
        className="mood__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={current ? `Mood: ${current.label}. Change the mood` : 'Choose the mood of this day'}
        title={current ? `Mood: ${current.label}` : 'How did the day feel?'}
        onClick={() => onOpenChange(!open)}
      >
        {seal}
      </button>
      {current && <span className="mood__label">{current.label}</span>}

      {open && (
        <PageSlip label="Choose the mood of this day" className={`slip--mood slip--${side}`} anchorRef={anchor} onClose={() => onOpenChange(false)}>
          <p className="slip__title">How did the day feel?</p>
          <div className="mood-grid" role="radiogroup" aria-label="Moods">
            {MOOD_DEFINITIONS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={mood === id}
                className="mood-choice"
                data-autofocus={mood === id || (!mood && id === 'happy') ? '' : undefined}
                onClick={() => choose(id)}
              >
                <span className="mood-choice__seal" aria-hidden>
                  <Icon strokeWidth={1.6} />
                </span>
                <span className="mood-choice__label">{label}</span>
              </button>
            ))}
          </div>
          {mood && (
            <button type="button" className="slip__quiet-action" onClick={() => choose(null)}>
              Lift the seal (no mood)
            </button>
          )}
        </PageSlip>
      )}
    </div>
  );
}
