import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { PagePhoto } from '@/hooks/useDiary';
import { getPhotoImage } from '@/services/database/photo.repository';
import type { DiaryDate } from '@/types/diary.types';
import { formatDiaryHeading } from '@/utils/formatting.utils';

interface PhotoViewerProps {
  date: DiaryDate;
  photos: readonly PagePhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  /** Resolves true once removed. */
  onRemove: (id: string) => Promise<boolean>;
  onClose: () => void;
}

/**
 * A photograph lifted out of the diary and held up to the light: the full image in a deckled
 * print, the day it belongs to written beneath. ← → move between the day's photographs, Esc puts
 * it back. Removing asks once more first, and takes only the photograph, never the entry.
 *
 * The full image is read from IndexedDB only now, shown through an object URL that is revoked
 * when the viewer moves on or closes. If the full image is missing, the thumbnail stands in.
 */
export function PhotoViewer({ date, photos, index, onIndexChange, onRemove, onClose }: PhotoViewerProps) {
  const photo = photos[index];
  const [full, setFull] = useState<{ id: string; url: string | null; missing: boolean } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Focus moves into the viewer and back to whatever opened it.
  useEffect(() => {
    opener.current = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true });
    };
  }, []);

  // Load the full image for the print on show; revoke its URL when it changes or closes.
  const photoId = photo?.id;
  useEffect(() => {
    if (!photoId) return;
    let url: string | null = null;
    let cancelled = false;
    getPhotoImage(photoId)
      .then((blob) => {
        if (cancelled) return;
        url = blob ? URL.createObjectURL(blob) : null;
        setFull({ id: photoId, url, missing: !blob });
      })
      .catch((error: unknown) => {
        console.error('[memoirium] Could not read a photograph', error);
        if (!cancelled) setFull({ id: photoId, url: null, missing: true });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photoId]);

  // A photograph removed elsewhere, or the last one removed: close.
  useEffect(() => {
    if (!photo) onCloseRef.current();
  }, [photo]);

  // Keys belong to the viewer while it is open, wherever focus is: Esc must never reach the
  // diary behind it (where it would close the book).
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const count = photos.length;
  const go = (step: number) => {
    setConfirming(false);
    onIndexChange((index + step + count) % count);
  };
  useEffect(() => {
    keys.current = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (confirming) setConfirming(false);
        else onCloseRef.current();
      } else if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && count > 1) {
        event.preventDefault();
        event.stopPropagation();
        setConfirming(false);
        onIndexChange((index + (event.key === 'ArrowRight' ? 1 : -1) + count) % count);
      }
    };
  });

  if (!photo) return null;
  const current = full?.id === photo.id ? full : null;
  const src = current?.url ?? photo.thumbUrl;

  const remove = async () => {
    setBusy(true);
    const removed = await onRemove(photo.id);
    setBusy(false);
    setConfirming(false);
    closeRef.current?.focus();
    if (removed && index >= count - 1 && index > 0) onIndexChange(index - 1);
  };

  return createPortal(
    <motion.div
      className="photo-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={`Photograph from ${formatDiaryHeading(date)}`}
      data-diary-control
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Tab') {
          // Keep focus within the viewer.
          const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled])')];
          const first = focusable[0];
          const last = focusable.at(-1);
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }
      }}
    >
      <motion.figure
        className="photo-viewer__print"
        initial={{ y: 24, rotate: -3, scale: 0.94 }}
        animate={{ y: 0, rotate: -0.8, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 0.61, 0.36, 1] }}
      >
        <button ref={closeRef} type="button" className="photo-viewer__close" aria-label="Put the photograph back" onClick={onClose}>
          <X aria-hidden strokeWidth={1.6} />
        </button>
        <img
          key={photo.id}
          className={`photo-viewer__image${current ? '' : ' photo-viewer__image--loading'}`}
          src={src}
          alt={`Photograph ${index + 1} of ${count}, ${formatDiaryHeading(date)}`}
          width={photo.width}
          height={photo.height}
        />
        <figcaption className="photo-viewer__caption">
          <span>{formatDiaryHeading(date)}</span>
          {count > 1 && (
            <span className="photo-viewer__count">
              {index + 1} of {count}
            </span>
          )}
        </figcaption>
        {current?.missing && <p className="photo-viewer__note">Only a small copy of this photograph remains.</p>}

        <div className="photo-viewer__actions">
          {confirming ? (
            <p className="photo-viewer__confirm" role="alert">
              Take this photograph out of the diary?{' '}
              <button type="button" className="photo-viewer__danger" disabled={busy} onClick={() => void remove()}>
                Remove it
              </button>{' '}
              <button type="button" className="slip__quiet-action" onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </p>
          ) : (
            <button type="button" className="slip__quiet-action" onClick={() => setConfirming(true)}>
              Remove photograph…
            </button>
          )}
        </div>
      </motion.figure>

      {count > 1 && (
        <>
          <button type="button" className="photo-viewer__nav photo-viewer__nav--prev" aria-label="Previous photograph" onClick={() => go(-1)}>
            <ChevronLeft aria-hidden strokeWidth={1.4} />
          </button>
          <button type="button" className="photo-viewer__nav photo-viewer__nav--next" aria-label="Next photograph" onClick={() => go(1)}>
            <ChevronRight aria-hidden strokeWidth={1.4} />
          </button>
        </>
      )}
    </motion.div>,
    document.body,
  );
}
