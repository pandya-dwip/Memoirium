import { useRef, type CSSProperties } from 'react';
import { useOverflow } from '@/hooks/useOverflow';
import { inkCss } from '@/components/editor/inks';
import type { InkColor } from '@/types/diary.types';

interface PageLinesProps {
  content: string;
  ink: InkColor;
}

/**
 * A page's writing as a picture: the same ruled lines, font and wrapping as the editor, so the
 * leaf in a page turn (and the inside of the cover) shows exactly what is written on the page.
 */
export function PageLines({ content, ink }: PageLinesProps) {
  const ref = useRef<HTMLDivElement>(null);
  const overflow = useOverflow(ref, content);
  return (
    <div ref={ref} className="writing" style={{ '--ink': inkCss(ink) } as CSSProperties} data-overflow={overflow}>
      {content}
    </div>
  );
}
