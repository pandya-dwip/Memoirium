import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { motion } from 'framer-motion';

interface PageSlipProps {
  /** Accessible name of the slip, e.g. "Choose the mood of this day". */
  label: string;
  /** Where on the page it sits (CSS class from editor.css). */
  className: string;
  /** The control that opened the slip: clicks on it don't count as "outside", and focus returns to it. */
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A small note tucked onto the page: the surface for every in-diary choice (mood, ink, date).
 * Closes on Escape or a click outside it, moves focus into itself when it opens and gives focus
 * back to its opener when it closes, so it works without a mouse.
 */
export function PageSlip({ label, className, anchorRef, onClose, children }: PageSlipProps) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const slip = ref.current;
    const anchor = anchorRef.current;
    const initial = slip?.querySelector<HTMLElement>('[data-autofocus]') ?? slip?.querySelector<HTMLElement>('button');
    initial?.focus();

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (slip?.contains(target) || anchor?.contains(target)) return;
      onCloseRef.current();
    };
    // If focus has fallen out of the slip to the page itself (an element inside it disappeared),
    // Escape still belongs to the slip, not to the diary behind it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const active = document.activeElement;
      if (active && active !== document.body) return;
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
      // The slip is gone by now, so focus that was inside it has fallen to <body>: hand it back to
      // the opener. If the reader clicked into something else (e.g. the page), leave it there.
      const active = document.activeElement;
      if (!active || active === document.body || slip?.contains(active)) anchor?.focus({ preventScroll: true });
    };
  }, [anchorRef]);

  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-label={label}
      data-diary-control
      className={`page-slip ${className}`}
      initial={{ opacity: 0, y: -6, rotate: -1.5 }}
      animate={{ opacity: 1, y: 0, rotate: -0.6 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onCloseRef.current();
        }
      }}
    >
      {children}
    </motion.div>
  );
}
