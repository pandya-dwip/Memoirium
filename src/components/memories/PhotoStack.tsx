import type { CSSProperties } from 'react';
import type { PagePhoto } from '@/hooks/useDiary';

interface PhotoStackProps {
  photos: readonly PagePhoto[];
  developing: number;
  /** Absent on pictures of a page. */
  onOpen?: (index: number) => void;
}

/** How each print in the little pile sits: angle and offset. Fixed, so a page looks the same each time. */
const LAYOUT: ReadonlyArray<{ rotate: number; x: number; y: number }> = [
  { rotate: -4, x: 0, y: 0.25 },
  { rotate: 3, x: 3.4, y: 0 },
  { rotate: -1.5, x: 6.8, y: 0.35 },
];

/**
 * The day's photographs, tucked in at the foot of the page as a small fan of old prints.
 * Three are shown; a pencilled note counts the rest. A print still being prepared shows as an
 * undeveloped one. Each print opens the viewer.
 */
export function PhotoStack({ photos, developing, onOpen }: PhotoStackProps) {
  const shown = photos.slice(0, LAYOUT.length);
  const pending = Math.min(developing, LAYOUT.length - shown.length);
  const more = photos.length - shown.length + (developing - pending);

  return (
    <div className="photo-stack" data-count={photos.length}>
      {shown.map((photo, index) => {
        const style = place(index);
        const image = <img src={photo.thumbUrl} alt="" draggable={false} className="print__image" />;
        return onOpen ? (
          <button
            key={photo.id}
            type="button"
            className="print"
            style={style}
            aria-label={`Photograph ${index + 1} of ${photos.length}. Open`}
            onClick={() => onOpen(index)}
          >
            {image}
          </button>
        ) : (
          <span key={photo.id} className="print" style={style}>
            {image}
          </span>
        );
      })}
      {Array.from({ length: pending }, (_, i) => (
        <span key={`developing-${i}`} className="print print--developing" style={place(shown.length + i)} role="status">
          <span className="print__image">developing…</span>
        </span>
      ))}
      {more > 0 &&
        (onOpen ? (
          <button type="button" className="photo-stack__more" onClick={() => onOpen(LAYOUT.length)}>
            +{more} more
          </button>
        ) : (
          <span className="photo-stack__more">+{more} more</span>
        ))}
    </div>
  );
}

function place(index: number): CSSProperties {
  const slot = LAYOUT[index] ?? LAYOUT[0];
  return { '--print-rotate': `${slot?.rotate ?? 0}deg`, '--print-x': `${slot?.x ?? 0}em`, '--print-y': `${slot?.y ?? 0}em`, zIndex: index + 1 } as CSSProperties;
}
