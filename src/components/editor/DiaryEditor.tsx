import { useRef, type CSSProperties } from 'react';
import { useOverflow } from '@/hooks/useOverflow';
import type { InkColor } from '@/types/diary.types';
import { inkCss } from './inks';

interface DiaryEditorProps {
  value: string;
  ink: InkColor;
  /** Accessible name, e.g. "Write for Monday, the 21st of December". */
  label: string;
  placeholder: string;
  /** False while the page's entry is still loading: typing must not race the stored text. */
  ready: boolean;
  onChange: (value: string) => void;
  onFocus: () => void;
}

/**
 * Writing directly on the page. A plain <textarea> styled as ink on the ruled parchment:
 * transparent, the rules scroll with the text so every line stays on its rule, and the caret
 * is the colour of the chosen ink. Native editing (selection, clipboard, undo, IME) is kept.
 * Pasted text arrives as plain text, so it cannot bring layout or styles onto the page.
 *
 * A page holds about 14 ruled lines. Writing beyond that is kept: the page scrolls, the last
 * line fades into the paper and the footer says the writing continues (see `useOverflow`).
 */
export function DiaryEditor({ value, ink, label, placeholder, ready, onChange, onFocus }: DiaryEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const overflow = useOverflow(ref, value);

  return (
    <textarea
      ref={ref}
      className="writing writing--editable"
      style={{ '--ink': inkCss(ink) } as CSSProperties}
      value={value}
      placeholder={ready ? placeholder : ''}
      aria-label={label}
      aria-busy={!ready}
      readOnly={!ready}
      spellCheck
      data-overflow={overflow}
      onChange={(event) => onChange(event.target.value)}
      onFocus={onFocus}
      onKeyDown={(event) => {
        // Esc puts the pen down (leaves the page); it does not close the book mid-sentence.
        if (event.key === 'Escape') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}
