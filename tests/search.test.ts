import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/services/database/db';
import { createEntry, getEntryByDate, syncEntry } from '@/services/database/diary.repository';
import { addPhoto } from '@/services/database/photo.repository';
import { searchEntries } from '@/services/database/search.repository';
import { buildExcerpt, findMatches, fold, parseQuery } from '@/services/search/search.service';

beforeEach(async () => {
  await db.open();
  await Promise.all([db.entries.clear(), db.photos.clear(), db.photoBlobs.clear()]);
});
afterAll(() => db.close());

const dates = async (query: string) => (await searchEntries(query)).results.map((r) => r.date);
const marked = (segments: { text: string; match: boolean }[]) => segments.filter((s) => s.match).map((s) => s.text);

describe('query parsing and matching', () => {
  it('folds case and accents', () => {
    expect(fold('Café ÉTÉ  Über')).toBe('cafe ete uber');
  });

  it('splits words and keeps quoted phrases whole', () => {
    expect(parseQuery('  Old "stone Bridge"  river ').needles).toEqual(['stone bridge', 'old', 'river']);
    expect(parseQuery('“curly quotes”').needles).toEqual(['curly quotes']);
    expect(parseQuery('   ').needles).toEqual([]);
    expect(parseQuery('""').needles).toEqual([]);
  });

  it('requires every word, anywhere, as part of a word', () => {
    const q = parseQuery('bridg wal');
    expect(findMatches('We walked to the bridges.', q)).not.toBeNull();
    expect(findMatches('We walked home.', q)).toBeNull();
  });

  it('matches a phrase across a line break, and reports original positions', () => {
    const text = 'the old\nstone bridge';
    const ranges = findMatches(text, parseQuery('"old stone"'));
    expect(ranges).toEqual([{ start: 4, end: 13 }]);
    expect(text.slice(4, 13)).toBe('old\nstone');
  });

  it('maps matches back through accented letters', () => {
    const text = 'Un café à Paris';
    const [range] = findMatches(text, parseQuery('cafe')) ?? [];
    expect(text.slice(range?.start, range?.end)).toBe('café');
  });

  it('builds a short excerpt around the first match with every match marked', () => {
    const text = `${'Long before. '.repeat(20)}Then the rain came, rain on the roof.${' After.'.repeat(30)}`;
    const ranges = findMatches(text, parseQuery('rain')) ?? [];
    const excerpt = buildExcerpt(text, ranges);
    expect(excerpt[0]?.text).toBe('… ');
    expect(excerpt.at(-1)?.text).toBe(' …');
    expect(marked(excerpt)).toEqual(['rain', 'rain']);
    expect(excerpt.map((s) => s.text).join('').length).toBeLessThan(200);
  });
});

describe('searching the diary', () => {
  beforeEach(async () => {
    await createEntry('2026-01-05', { content: 'We walked to the old stone bridge in the snow.' });
    await createEntry('2026-03-14', { content: 'Bridges, bridges everywhere. My BRIDGE essay is done.' });
    await createEntry('2026-06-01', { content: 'A stone in my shoe all day.' });
    await createEntry('2026-06-02', { content: '', mood: 'tired' });
    await syncEntry('2026-07-04', {
      content: 'Fireworks.',
      mood: null,
      inkColor: 'classic-black',
      isSpecialMemory: true,
      specialTitle: 'Our first summer by the bridge',
    });
  });

  it('finds an exact word, newest first, with dates and excerpts', async () => {
    const { results, total } = await searchEntries('snow');
    expect(total).toBe(1);
    expect(results[0]).toMatchObject({ date: '2026-01-05' });
    expect(marked(results[0]?.excerpt ?? [])).toEqual(['snow']);
  });

  it('matches part of a word, in any case, across several days', async () => {
    expect(await dates('BRIDG')).toEqual(['2026-07-04', '2026-03-14', '2026-01-05']);
  });

  it('matches a phrase only where the words are together', async () => {
    expect(await dates('"stone bridge"')).toEqual(['2026-01-05']);
    expect(await dates('stone bridge')).toEqual(['2026-01-05']);
    expect(await dates('stone')).toEqual(['2026-06-01', '2026-01-05']);
  });

  it('finds special-memory titles', async () => {
    const { results } = await searchEntries('first summer');
    expect(results[0]).toMatchObject({ date: '2026-07-04', specialTitle: 'Our first summer by the bridge' });
    expect(marked(results[0]?.titleMatch ?? [])).toEqual(['first', 'summer']);
  });

  it('returns nothing for an empty query or no match, and skips days without words', async () => {
    expect(await searchEntries('   ')).toEqual({ results: [], total: 0 });
    expect(await searchEntries('zebra')).toEqual({ results: [], total: 0 });
    expect(await dates('tired')).toEqual([]);
  });

  it('sees saved edits', async () => {
    expect(await dates('lighthouse')).toEqual([]);
    await syncEntry('2026-06-01', { content: 'A stone, and later a lighthouse.', mood: null, inkColor: 'classic-black', isSpecialMemory: false, specialTitle: '' });
    expect(await dates('lighthouse')).toEqual(['2026-06-01']);
  });

  it('reports the total beyond the limit', async () => {
    const outcome = await searchEntries('e', 2);
    expect(outcome.results).toHaveLength(2);
    expect(outcome.total).toBe(4);
  });

  it('never changes an entry and never reads photographs', async () => {
    const before = await getEntryByDate('2026-01-05');
    await addPhoto('2026-01-05', { full: new Blob(['x']), thumbnail: new Blob(['y']), width: 1, height: 1 }, 'classic-black');
    const photosRead = { count: 0 };
    const hook = () => {
      photosRead.count += 1;
    };
    db.photos.hook('reading', hook);
    db.photoBlobs.hook('reading', hook);
    await searchEntries('bridge');
    db.photos.hook('reading').unsubscribe(hook);
    db.photoBlobs.hook('reading').unsubscribe(hook);
    expect(photosRead.count).toBe(0);
    const after = await getEntryByDate('2026-01-05');
    expect(after?.content).toBe(before?.content);
    expect(after?.updatedAt).toBe((await getEntryByDate('2026-01-05'))?.updatedAt);
  });
});
