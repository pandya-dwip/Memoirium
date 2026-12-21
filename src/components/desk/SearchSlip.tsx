import { useEffect, useRef, useState, type RefObject } from 'react';
import { PageSlip } from '@/components/common/PageSlip';
import { GiltStar } from '@/components/diary/Ornaments';
import { searchEntries, type SearchOutcome } from '@/services/database/search.repository';
import type { ExcerptSegment } from '@/services/search/search.service';
import type { DiaryDate } from '@/types/diary.types';
import { formatDiaryHeading } from '@/utils/formatting.utils';

interface SearchSlipProps {
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Saves pending edits first, so the search sees exactly what is on the pages. */
  flush: () => Promise<boolean>;
  onNavigate: (date: DiaryDate) => void;
}

const DEBOUNCE_MS = 220;

/**
 * The diary's index, as a slip of paper: type a word or a "quoted phrase", and the days that
 * mention it are listed newest first with the passage around it. Choosing one opens the diary
 * at that day. Searching only reads.
 */
export function SearchSlip({ anchorRef, onClose, flush, onNavigate }: SearchSlipProps) {
  const [query, setQuery] = useState('');
  const [outcome, setOutcome] = useState<(SearchOutcome & { query: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });

  const trimmed = query.trim();
  useEffect(() => {
    if (!trimmed) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      flushRef
        .current()
        .then(() => searchEntries(trimmed))
        .then((result) => {
          if (!cancelled) {
            setFailed(false);
            setOutcome({ ...result, query: trimmed });
          }
        })
        .catch((error: unknown) => {
          console.error('[memoirium] Search failed', error);
          if (!cancelled) setFailed(true);
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed]);

  const current = trimmed && outcome?.query === trimmed ? outcome : null;

  return (
    <PageSlip label="Search the diary" className="desk-slip desk-slip--search" anchorRef={anchorRef} onClose={onClose}>
      <p className="slip__title">Search the diary</p>
      <input
        className="search-slip__input"
        type="search"
        value={query}
        placeholder="A word, or a “phrase”…"
        aria-label="Search the diary"
        aria-describedby="search-help"
        data-autofocus=""
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => setQuery(event.target.value)}
      />
      <p id="search-help" className="search-slip__help">
        Finds words inside words, in any case. Put a phrase in quotes to find it exactly.
      </p>

      <div className="search-slip__results" aria-live="polite">
        {failed && <p className="search-slip__empty">The diary could not be searched just now.</p>}
        {!failed && current && current.total === 0 && (
          <p className="search-slip__empty">No day mentions {/^["“”]/.test(current.query.trim()) ? current.query.trim() : `“${current.query.trim()}”`}.</p>
        )}
        {!failed && current && current.total > 0 && (
          <>
            <p className="search-slip__count">
              {current.total === 1 ? 'One day' : `${current.total} days`}
              {current.total > current.results.length ? `, the latest ${current.results.length} shown` : ''}
            </p>
            <ol className="search-results">
              {current.results.map((result) => (
                <li key={result.date}>
                  <button type="button" className="search-result" onClick={() => onNavigate(result.date)}>
                    <span className="search-result__date">
                      {formatDiaryHeading(result.date)}
                      {result.isSpecialMemory && <GiltStar className="search-result__star" />}
                    </span>
                    {result.isSpecialMemory && result.specialTitle && (
                      <span className="search-result__title">
                        <Segments segments={result.titleMatch ?? [{ text: result.specialTitle, match: false }]} />
                      </span>
                    )}
                    {result.excerpt.length > 0 && (
                      <span className="search-result__excerpt">
                        <Segments segments={result.excerpt} />
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </PageSlip>
  );
}

function Segments({ segments }: { segments: readonly ExcerptSegment[] }) {
  return segments.map((segment, i) => (segment.match ? <mark key={i}>{segment.text}</mark> : <span key={i}>{segment.text}</span>));
}
