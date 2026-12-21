import { useLayoutEffect, useState, type RefObject } from 'react';

/** `none` | `more` (text continues below the visible lines) | `end` (scrolled to the last line). */
export type OverflowState = 'none' | 'more' | 'end';

/** Tracks whether the writing runs past the visible lines, for the fade and the footer hint. */
export function useOverflow(ref: RefObject<HTMLElement | null>, content: string): OverflowState {
  const [state, setState] = useState<OverflowState>('none');

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const overflowing = el.scrollHeight > el.clientHeight + 2;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      setState(!overflowing ? 'none' : atEnd ? 'end' : 'more');
    };
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [ref, content]);

  return state;
}
