import { useId, useRef, type CSSProperties } from 'react';
import type { InkColor } from '@/types/diary.types';
import { PageSlip } from '@/components/common/PageSlip';
import { INK_DEFINITIONS, inkCss, inkLabel } from './inks';

interface InkSelectorProps {
  ink: InkColor;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (ink: InkColor) => void;
  side: 'left' | 'right';
}

/** A small glass ink bottle, filled with `color`. Original artwork. */
export function InkBottle({ color, className }: { color: string; className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 30" className={className} aria-hidden style={{ '--bottle-ink': color } as CSSProperties}>
      <defs>
        <linearGradient id={`${id}-glass`} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0.05" />
          <stop offset="1" stopColor="#000" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      {/* cork */}
      <rect x="8.5" y="1" width="7" height="5" rx="1.2" fill="#8a6240" />
      <rect x="8.5" y="1" width="7" height="1.6" rx="0.8" fill="#a57a52" />
      {/* neck and body */}
      <path d="M9.5 6h5v3.2c4.8 1 7.5 4 7.5 8.3V25a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-7.5c0-4.3 2.7-7.3 7.5-8.3Z" fill="var(--bottle-ink)" />
      <path d="M2.4 17.2h19.2" stroke="#fff" strokeOpacity="0.25" strokeWidth="0.6" />
      <path d="M9.5 6h5v3.2c4.8 1 7.5 4 7.5 8.3V25a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-7.5c0-4.3 2.7-7.3 7.5-8.3Z" fill={`url(#${id}-glass)`} stroke="#3a2516" strokeOpacity="0.55" strokeWidth="0.8" />
      <rect x="6.5" y="19.5" width="11" height="4.6" rx="0.5" fill="#e3cfa2" opacity="0.7" />
      <path d="M8.5 21.8h7" stroke="#6b4a2f" strokeWidth="0.5" strokeOpacity="0.5" />
    </svg>
  );
}

/**
 * The page's ink: a small bottle beside the mood seal. Clicking it sets out the four bottles on
 * a slip; the chosen ink colours this page's writing (and becomes the pen for new pages).
 */
export function InkSelector({ ink, open, onOpenChange, onChange, side }: InkSelectorProps) {
  const anchor = useRef<HTMLButtonElement>(null);

  return (
    <div className="ink">
      <button
        ref={anchor}
        type="button"
        className="ink__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Ink: ${inkLabel(ink)}. Change the ink`}
        title={`Ink: ${inkLabel(ink)}`}
        onClick={() => onOpenChange(!open)}
      >
        <InkBottle color={inkCss(ink)} className="ink__bottle" />
      </button>

      {open && (
        <PageSlip label="Choose the ink for this page" className={`slip--ink slip--${side}`} anchorRef={anchor} onClose={() => onOpenChange(false)}>
          <p className="slip__title">Dip the pen</p>
          <div className="ink-row" role="radiogroup" aria-label="Inks">
            {INK_DEFINITIONS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={ink === id}
                className="ink-choice"
                data-autofocus={ink === id ? '' : undefined}
                onClick={() => {
                  onChange(id);
                  onOpenChange(false);
                }}
              >
                <InkBottle color={inkCss(id)} className="ink-choice__bottle" />
                <span className="ink-choice__label" style={{ color: inkCss(id) }}>
                  {label}
                </span>
              </button>
            ))}
          </div>
        </PageSlip>
      )}
    </div>
  );
}
