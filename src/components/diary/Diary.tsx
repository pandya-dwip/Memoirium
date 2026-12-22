import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type Ref, type SyntheticEvent, type TouchEvent } from 'react';
import { motion, useReducedMotion, useTransform } from 'framer-motion';
import { useBookChoreography } from '@/hooks/useBookChoreography';
import { useBookmark } from '@/hooks/useBookmark';
import { useBookState } from '@/hooks/useBookState';
import { useDiary } from '@/hooks/useDiary';
import { resolveTurnLayout, usePageTurn, type TurnDirection } from '@/hooks/usePageTurn';
import { ASSETS } from '@/services/assets/asset.manifest';
import { useSound } from '@/store/audio.context';
import { isBlankDraft, type DiaryDate } from '@/types/diary.types';
import { addDays, spreadDates, spreadStartFor, todayDiaryDate } from '@/utils/date.utils';
import { BookClasp } from './BookClasp';
import { BookmarkRibbon, type RibbonPlacement } from './BookmarkRibbon';
import { DiaryCover } from './DiaryCover';
import type { PageActions } from './DiaryPage';
import { DiaryPages } from './DiaryPages';
import { PageFlip } from './PageFlip';

const sceneStyle = {
  '--tex-leather': `url("${ASSETS.textures.coverLeather}")`,
  '--tex-parchment': `url("${ASSETS.textures.pageParchment}")`,
} as CSSProperties;

/** Days in one spread: a leaf turns two days at a time. */
const SPREAD_DAYS = 2;

/**
 * Phones held upright: the reader is brought close to one page of the open spread (diary.css,
 * "Close reading"). Keep in step with that media query.
 */
const CLOSE_READING = '(max-width: 640px) and (orientation: portrait)';
/** A horizontal swipe at least this long (px) turns to the other page. */
const SWIPE_PX = 48;

type Side = 'left' | 'right';
const sideOf = (date: DiaryDate): Side => (spreadStartFor(date) === date ? 'left' : 'right');

/** True when a key press belongs to something else: writing, or a slip such as the almanac. */
function isOwnedElsewhere(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return true;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.matches('textarea, input, select') || Boolean(target.closest('[data-diary-control]'));
}

/** What the desk (search) can ask of the diary. */
export interface DiaryHandle {
  /** Opens the diary at `date`: turns to it if open, or lays the book open there if closed. */
  goTo: (date: DiaryDate) => void;
  /** Undoes the clasp and opens the book, if it is closed (after the PIN was entered). */
  open: () => void;
  /** Writes pending edits now (so a search sees them). */
  flush: () => Promise<boolean>;
}

interface DiaryProps {
  /** While locked the diary shows no pages and will not open; the clasp asks for the PIN instead. */
  locked: boolean;
  onLockedClasp: () => void;
  /** The book has been closed and fastened (the lock re-engages here). */
  onFastened?: () => void;
  ref?: Ref<DiaryHandle>;
}

/**
 * The diary as a physical object holding the writer's real entries. Owns its physical state
 * (closed → unlocking → opening → open → closing → locking) and which spread lies open; every
 * moving part is its own component, and the entries come from `useDiary`.
 *
 * Each spread shows two consecutive days (left = the earlier). The book opens where the ribbon
 * was left (or at today), and never turns to days that have not happened yet.
 *
 * Interaction:
 *   clasp                        unlock (closed) / close and fasten (open)
 *   page corners, ← →            turn back / forward a leaf (two days)
 *   a page's date                the almanac: choose any day up to today
 *   writing on a page            saved as you go; mood seal and ink bottle in the page's corner
 *   Esc                          put the pen down (while writing) / close the diary
 */
export function Diary({ locked, onLockedClasp, onFastened, ref }: DiaryProps) {
  const play = useSound();
  const reducedMotion = useReducedMotion() ?? false;
  const today = useMemo(() => todayDiaryDate(), []);
  const [phase, dispatch] = useBookState();
  const motion$ = useBookChoreography(phase, dispatch);
  const [pageTurn, turnDispatch] = usePageTurn(today);
  const bookmark = useBookmark();
  const diary = useDiary();
  const bookRef = useRef<HTMLDivElement>(null);
  // Which page of the spread is in view when reading close (phones); ignored by wider layouts.
  const [view, setView] = useState<Side>('left');

  // Closed, the book is the right half of the spread; it slides to centre the spine as it opens.
  const bookX = useTransform(motion$.openProgress, [0, 1], ['-25%', '0%']);

  const isOpen = phase === 'open';
  const { turning, spread, latest } = pageTurn;
  const canTurn = isOpen && !turning;

  // Lay the book open at the ribbon once it has been read (before the clasp can be undone).
  const placed = useRef(false);
  useEffect(() => {
    if (!bookmark.ready || placed.current) return;
    placed.current = true;
    const date = bookmark.date && bookmark.date < today ? bookmark.date : today;
    if (bookmark.date) turnDispatch({ type: 'place', date });
    setView(sideOf(date));
  }, [bookmark.ready, bookmark.date, today, turnDispatch]);

  // Read the open spread and its neighbours, so a turn never shows a page still loading.
  const { ensureLoaded, clear } = diary;
  useEffect(() => {
    if (!bookmark.ready || locked) return;
    const around = [spread, addDays(spread, -SPREAD_DAYS), addDays(spread, SPREAD_DAYS)];
    if (turning) around.push(turning.to);
    void ensureLoaded(around.flatMap((left) => spreadDates(left)));
  }, [bookmark.ready, locked, spread, turning, ensureLoaded]);

  // Locking again forgets every page held in memory (after saving it).
  useEffect(() => {
    if (locked) void clear();
  }, [locked, clear]);

  // The book's sounds follow its physical state, so they play once per movement.
  const previousPhase = useRef(phase);
  useEffect(() => {
    const before = previousPhase.current;
    previousPhase.current = phase;
    if (before === phase) return;
    if (phase === 'unlocking') play('claspUnlock', { brief: reducedMotion });
    else if (phase === 'opening') play('coverOpen');
    else if (phase === 'closing') play('coverClose');
    else if (phase === 'locking') play('claspLock');
    // With reduced motion the closing stages can pass within one render, so any arrival at
    // `closed` counts as fastened (it is the only way back to closed).
    else if (phase === 'closed') onFastened?.();
  }, [phase, play, onFastened, reducedMotion]);

  const turningKey = turning ? `${turning.from}-${turning.to}` : null;
  useEffect(() => {
    if (turningKey) play('pageTurn');
  }, [turningKey, play]);

  /** Lift the pen before the page moves: no caret is left in a page that is turning away. */
  const putPenDown = useCallback(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && bookRef.current?.contains(active)) active.blur();
  }, []);

  const { flushAll } = diary;
  const { mark } = bookmark;

  const turn = useCallback(
    (direction: TurnDirection) => {
      if (!canTurn) return;
      const target = addDays(spread, direction === 'next' ? SPREAD_DAYS : -SPREAD_DAYS);
      if (target > latest) return;
      putPenDown();
      void flushAll();
      turnDispatch({ type: 'turn', direction });
      mark(target);
      // Reading close, the view follows the leaf: forward to the new left page, back to the right.
      setView(direction === 'next' ? 'left' : 'right');
    },
    [canTurn, spread, latest, putPenDown, flushAll, turnDispatch, mark],
  );
  const finishTurn = useCallback(() => turnDispatch({ type: 'turnFinished' }), [turnDispatch]);

  const pick = useCallback(
    (date: DiaryDate) => {
      if (!canTurn || date > today) return;
      mark(date);
      setView(sideOf(date));
      if (spreadStartFor(date) === spread) return;
      putPenDown();
      void flushAll();
      void ensureLoaded(spreadDates(spreadStartFor(date)));
      turnDispatch({ type: 'jump', date });
    },
    [canTurn, today, spread, mark, putPenDown, flushAll, ensureLoaded, turnDispatch],
  );

  const close = useCallback(() => {
    putPenDown();
    void flushAll();
    dispatch({ type: 'close' });
  }, [putPenDown, flushAll, dispatch]);

  const activateClasp = useCallback(() => {
    if (phase === 'closed' && locked) onLockedClasp();
    else if (phase === 'closed' && bookmark.ready) dispatch({ type: 'unlock' });
    else if (phase === 'open' && !turning) close();
  }, [phase, locked, onLockedClasp, bookmark.ready, turning, dispatch, close]);

  useImperativeHandle(
    ref,
    () => ({
      goTo: (date) => {
        if (date > today) return;
        if (phase === 'open') pick(date);
        else if (phase === 'closed' && !locked && bookmark.ready) {
          mark(date);
          turnDispatch({ type: 'place', date });
          setView(sideOf(date));
          dispatch({ type: 'unlock' });
        }
      },
      open: () => {
        if (phase === 'closed' && !locked && bookmark.ready) dispatch({ type: 'unlock' });
      },
      flush: flushAll,
    }),
    [today, phase, pick, locked, bookmark.ready, mark, turnDispatch, dispatch, flushAll],
  );

  // Keyboard: arrows turn pages, Escape closes. Keys meant for the writing or a slip are left alone.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isOwnedElsewhere(event)) return;
      if (event.key === 'ArrowRight') turn('next');
      else if (event.key === 'ArrowLeft') turn('prev');
      else if (event.key === 'Escape' && isOpen && !turning) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn, isOpen, turning, close]);

  // Reading close: a page that is touched or receives focus comes into view, and a swipe moves
  // to the other page of the spread, then turns the leaf.
  const showSideOf = useCallback((event: SyntheticEvent) => {
    const block = (event.target as Element).closest('.page-block--left, .page-block--right');
    if (block) setView(block.classList.contains('page-block--left') ? 'left' : 'right');
  }, []);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    swipeStart.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = swipeStart.current;
    const touch = event.changedTouches[0];
    swipeStart.current = null;
    if (!start || !touch || !isOpen || turning || !window.matchMedia(CLOSE_READING).matches) return;
    const dx = touch.clientX - start.x;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 2 * Math.abs(touch.clientY - start.y)) return;
    if (dx < 0) {
      if (view === 'left') setView('right');
      else turn('next');
    } else if (view === 'right') setView('left');
    else turn('prev');
  };

  // Stable across keystrokes, so writing on one page does not re-render the other.
  const pagesRef = useRef(diary.pages);
  pagesRef.current = diary.pages;
  const { edit, retry, addPhotos, removePhoto, dismissPhotoNote } = diary;
  const actions = useMemo<PageActions>(
    () => ({
      today,
      edit: (date, change) => {
        const before = pagesRef.current[date]?.draft.content;
        edit(date, change);
        // The nib on paper: only while words are being added, and rate-limited by the engine.
        if (change.content !== undefined && before !== undefined && change.content.length > before.length) play('pen');
      },
      focus: mark,
      retrySave: (date) => void retry(date),
      reload: (date) => void ensureLoaded([date]),
      pick,
      marks: (date) => {
        const page = pagesRef.current[date];
        if (page?.load !== 'ready') return undefined;
        return { written: !isBlankDraft(page.draft) || page.photos.length > 0, special: page.draft.isSpecialMemory };
      },
      addPhotos: (date, files) => void addPhotos(date, files),
      removePhoto,
      dismissPhotoNote,
    }),
    [today, edit, play, mark, retry, ensureLoaded, pick, addPhotos, removePhoto, dismissPhotoNote],
  );

  const layout = turning ? resolveTurnLayout(turning) : null;
  const leftDate = layout?.staticLeftSpread ?? spread;
  const rightDate = addDays(layout?.staticRightSpread ?? spread, 1);
  const pageOf = (date: DiaryDate) => (locked ? undefined : diary.pages[date]);

  // The ribbon lies in the spread holding the bookmarked day.
  const visibleSpread = turning ? turning.to : spread;
  const markedSpread = bookmark.date ? spreadStartFor(bookmark.date) : visibleSpread;
  const ribbonPlacement: RibbonPlacement = !isOpen
    ? 'closed'
    : markedSpread === visibleSpread
      ? 'here'
      : markedSpread < visibleSpread
        ? 'before'
        : 'after';

  return (
    <section
      className="diary-scene"
      style={sceneStyle}
      aria-label="Memoirium, your diary"
      data-phase={phase}
      data-view={view}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <h1 className="sr-only">Memoirium</h1>
      <motion.div ref={bookRef} className="diary-book" style={{ x: bookX }} onFocusCapture={showSideOf} onPointerDownCapture={showSideOf}>
        <DiaryPages
          leftDate={leftDate}
          rightDate={rightDate}
          leftPage={pageOf(leftDate)}
          rightPage={pageOf(rightDate)}
          actions={canTurn ? actions : undefined}
          showLeftPage={isOpen}
          openProgress={motion$.openProgress}
          canTurnNext={canTurn && addDays(spread, SPREAD_DAYS) <= latest}
          canTurnPrev={canTurn}
          onTurn={turn}
        />
        <DiaryCover
          coverAngle={motion$.coverAngle}
          openProgress={motion$.openProgress}
          insideDate={spread}
          // Lying open, the flat left page covers this copy: leaving it out spares a re-render of the
          // whole entry on every keystroke written on the left page.
          insidePage={isOpen ? undefined : pageOf(spread)}
        />
        <BookmarkRibbon
          placement={ribbonPlacement}
          onPull={() => {
            play('ribbon');
            mark(spread);
          }}
        />
        {turning && layout && (
          <PageFlip
            key={`${turning.from}-${turning.to}`}
            direction={turning.direction}
            front={{ date: addDays(layout.leafFrontSpread, 1), page: pageOf(addDays(layout.leafFrontSpread, 1)) }}
            back={{ date: layout.leafBackSpread, page: pageOf(layout.leafBackSpread) }}
            onFinished={finishTurn}
          />
        )}
        <BookClasp
          phase={phase}
          strapAngle={motion$.strapAngle}
          knobAngle={motion$.knobAngle}
          claspPress={motion$.claspPress}
          onActivate={activateClasp}
        />
      </motion.div>
    </section>
  );
}
