/**
 * Handing a backup file to the reader.
 *
 * Where the browser offers a save dialog (`showSaveFilePicker`, Chromium-based browsers), the file
 * is written through it, so we know the write finished. Elsewhere the file is offered as a
 * download; the browser then owns the rest, and we can only say the file was handed over.
 */

export type SaveOutcome = 'saved' | 'downloaded' | 'cancelled';

interface SaveFilePickerWindow {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{ createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }> }>;
}

export async function saveBackupFile(blob: Blob, fileName: string): Promise<SaveOutcome> {
  const picker = (window as Window & SaveFilePickerWindow).showSaveFilePicker;
  // The save dialog must not be used inside a cross-origin frame; fall back to a download there.
  if (typeof picker === 'function' && window.self === window.top) {
    let handle;
    try {
      handle = await picker({
        suggestedName: fileName,
        types: [{ description: 'MEMOIRIUM backup', accept: { 'application/json': ['.json'] } }],
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      return download(blob, fileName);
    }
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return 'saved';
  }
  return download(blob, fileName);
}

function download(blob: Blob, fileName: string): SaveOutcome {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  // Firefox needs the link in the document; the URL must outlive the click a little.
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}
