import { APP_CONFIG } from '@/app/app.config';

/**
 * Turning a chosen file into what the diary stores: the image itself (scaled down if it is
 * huge) and a small thumbnail for the page. Decoding uses `createImageBitmap`, which decodes off
 * the main thread, and encoding uses an `OffscreenCanvas` where available, so writing stays
 * responsive while a photograph is "developed". No network, no dependencies.
 */

/** Image types every target browser can decode. (HEIC, for example, is refused with a message.) */
export const SUPPORTED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'] as const;

export type PhotoErrorReason = 'unsupported' | 'too-large' | 'unreadable' | 'limit' | 'storage';

export class PhotoError extends Error {
  constructor(
    readonly reason: PhotoErrorReason,
    message: string,
  ) {
    super(message);
    this.name = 'PhotoError';
  }
}

export interface ProcessedPhoto {
  /** The image to keep: the original file, or a re-encoded copy if it was very large. */
  full: Blob;
  thumbnail: Blob;
  width: number;
  height: number;
}

/** Rejects files the diary cannot keep, before any decoding. */
export function checkPhotoFile(file: { name: string; type: string; size: number }): void {
  if (!(SUPPORTED_PHOTO_TYPES as readonly string[]).includes(file.type)) {
    const kind = file.type || file.name.split('.').pop() || 'unknown';
    throw new PhotoError('unsupported', `"${file.name}" is not a photograph the diary can keep (${kind}). Use JPEG, PNG, WebP, GIF or AVIF.`);
  }
  if (file.size > APP_CONFIG.photos.maxFileBytes) {
    const mb = Math.round(APP_CONFIG.photos.maxFileBytes / (1024 * 1024));
    throw new PhotoError('too-large', `"${file.name}" is larger than ${mb} MB.`);
  }
  if (file.size === 0) throw new PhotoError('unreadable', `"${file.name}" is empty.`);
}

/** Scales `width × height` to fit within `maxEdge`, keeping the aspect ratio. Never enlarges. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Whether the stored copy should be re-encoded rather than kept as the original file. */
export function needsReencode(file: { type: string; size: number }, width: number, height: number): boolean {
  if (file.type === 'image/gif') return false; // keep animation; GIFs are small
  return Math.max(width, height) > APP_CONFIG.photos.maxStoredEdge || file.size > 6 * 1024 * 1024;
}

async function encode(source: ImageBitmap, width: number, height: number, quality: number): Promise<Blob> {
  const draw = (ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D) => {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);
  };
  // WebP where the browser can encode it, JPEG otherwise (Safari encodes PNG for unknown types).
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new PhotoError('unreadable', 'Could not prepare the photograph.');
    draw(ctx);
    const webp = await canvas.convertToBlob({ type: 'image/webp', quality });
    return webp.type === 'image/webp' ? webp : canvas.convertToBlob({ type: 'image/jpeg', quality });
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('unreadable', 'Could not prepare the photograph.');
  draw(ctx);
  const toBlob = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  const webp = await toBlob('image/webp');
  const blob = webp?.type === 'image/webp' ? webp : await toBlob('image/jpeg');
  if (!blob) throw new PhotoError('unreadable', 'Could not prepare the photograph.');
  return blob;
}

/** Validates, decodes and prepares a photograph for storage. */
export async function processPhoto(file: File): Promise<ProcessedPhoto> {
  checkPhotoFile(file);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoError('unreadable', `"${file.name}" could not be read as an image.`);
  }
  try {
    const { width, height } = bitmap;
    const thumbSize = fitWithin(width, height, APP_CONFIG.photos.thumbnailEdge);
    const thumbnail = await encode(bitmap, thumbSize.width, thumbSize.height, 0.82);
    if (!needsReencode(file, width, height)) return { full: file, thumbnail, width, height };
    const stored = fitWithin(width, height, APP_CONFIG.photos.maxStoredEdge);
    const full = await encode(bitmap, stored.width, stored.height, 0.88);
    return { full, thumbnail, width: stored.width, height: stored.height };
  } finally {
    bitmap.close();
  }
}
