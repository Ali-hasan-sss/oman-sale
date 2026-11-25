import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

import { MAX_IMAGE_DIMENSION, MAX_MEDIA_UPLOAD_BYTES, MAX_VIDEO_DIMENSION } from '@/lib/media-limits';

export class MediaCompressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MediaCompressionError';
  }
}

export class MediaUploadCancelledError extends Error {
  constructor(message = 'Upload cancelled') {
    super(message);
    this.name = 'MediaUploadCancelledError';
  }
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new MediaUploadCancelledError();
  }
}

function replaceExtension(fileName: string, extension: string) {
  return fileName.replace(/\.[^.]+$/, '') + extension;
}

function readFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new MediaCompressionError('Could not read image file'));
    };

    image.src = url;
  });
}

function scaleDimensions(width: number, height: number, maxDimension: number) {
  if (width <= maxDimension && height <= maxDimension) {
    return { width, height };
  }

  const ratio = Math.min(maxDimension / width, maxDimension / height);
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio))
  };
}

async function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });
}

async function renderCompressedImage(file: File, maxDimension: number, mimeType: string, quality: number) {
  const image = await readFileAsImage(file);
  const { width, height } = scaleDimensions(image.naturalWidth, image.naturalHeight, maxDimension);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new MediaCompressionError('Could not prepare image compression');
  }

  context.drawImage(image, 0, 0, width, height);
  const blob = await canvasToBlob(canvas, mimeType, quality);
  if (!blob) {
    throw new MediaCompressionError('Could not compress image');
  }

  const extension = mimeType === 'image/webp' ? '.webp' : '.jpg';
  return new File([blob], replaceExtension(file.name, extension), { type: mimeType, lastModified: Date.now() });
}

/** True when client-side compression will actually run (not a no-op). */
export async function mediaNeedsCompression(file: File, maxBytes = MAX_MEDIA_UPLOAD_BYTES): Promise<boolean> {
  if (file.type.startsWith('video/')) {
    return file.size > maxBytes;
  }

  if (file.type.startsWith('image/')) {
    if (file.size > maxBytes) return true;
    try {
      const image = await readFileAsImage(file);
      return image.naturalWidth > MAX_IMAGE_DIMENSION || image.naturalHeight > MAX_IMAGE_DIMENSION;
    } catch {
      return true;
    }
  }

  return file.size > maxBytes;
}

export async function compressImageForUpload(
  file: File,
  maxBytes = MAX_MEDIA_UPLOAD_BYTES,
  signal?: AbortSignal
): Promise<File> {
  throwIfAborted(signal);

  if (!file.type.startsWith('image/')) {
    return file;
  }

  if (file.size <= maxBytes) {
    const image = await readFileAsImage(file);
    throwIfAborted(signal);
    const fitsDimensions =
      image.naturalWidth <= MAX_IMAGE_DIMENSION && image.naturalHeight <= MAX_IMAGE_DIMENSION;
    if (fitsDimensions) {
      return file;
    }
  }

  const outputMimeType = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
  const qualities = [0.86, 0.76, 0.66, 0.56, 0.46];
  const dimensions = [MAX_IMAGE_DIMENSION, 1600, 1280, 1024, 800];

  let smallest: File | null = null;

  for (const maxDimension of dimensions) {
    for (const quality of qualities) {
      throwIfAborted(signal);
      const compressed = await renderCompressedImage(file, maxDimension, outputMimeType, quality);
      if (!smallest || compressed.size < smallest.size) {
        smallest = compressed;
      }
      if (compressed.size <= maxBytes) {
        return compressed;
      }
    }
  }

  if (smallest && smallest.size <= maxBytes) {
    return smallest;
  }

  throw new MediaCompressionError('الصورة كبيرة جداً حتى بعد الضغط. جرّب صورة أصغر.');
}

let ffmpegLoader: Promise<FFmpeg> | null = null;
let activeFfmpeg: FFmpeg | null = null;

function resetFfmpeg() {
  ffmpegLoader = null;
  activeFfmpeg = null;
}

async function getFfmpeg(onLoadProgress?: (ratio: number) => void, signal?: AbortSignal) {
  throwIfAborted(signal);

  if (!ffmpegLoader) {
    ffmpegLoader = (async () => {
      const ffmpeg = new FFmpeg();
      const baseURL = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm';
      onLoadProgress?.(0.02);
      const [coreURL, wasmURL] = await Promise.all([
        toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm')
      ]);
      throwIfAborted(signal);
      onLoadProgress?.(0.05);
      await ffmpeg.load({ coreURL, wasmURL });
      throwIfAborted(signal);
      onLoadProgress?.(0.08);
      activeFfmpeg = ffmpeg;
      return ffmpeg;
    })().catch((error) => {
      resetFfmpeg();
      throw error;
    });
  }

  return ffmpegLoader;
}

export function abortActiveMediaCompression() {
  try {
    activeFfmpeg?.terminate();
  } catch {
    // ignore
  }
  resetFfmpeg();
}

function getVideoExtension(file: File) {
  const fromName = file.name.split('.').pop()?.toLowerCase();
  if (fromName && ['mp4', 'webm', 'mov', 'quicktime'].includes(fromName)) {
    return fromName === 'quicktime' ? 'mov' : fromName;
  }

  if (file.type === 'video/webm') return 'webm';
  if (file.type === 'video/quicktime') return 'mov';
  return 'mp4';
}

type VideoEncodePass = { scale: number; crf: number };

/**
 * Pick a short encode plan from how oversized the file is.
 * Most videos finish in a single ultrafast pass; a fallback exists only when needed.
 */
function pickVideoEncodePlan(fileSize: number, maxBytes: number): VideoEncodePass[] {
  const ratio = fileSize / Math.max(1, maxBytes);

  if (ratio <= 1.6) {
    return [{ scale: Math.min(MAX_VIDEO_DIMENSION, 960), crf: 30 }];
  }

  if (ratio <= 2.8) {
    return [
      { scale: 720, crf: 32 },
      { scale: 540, crf: 34 }
    ];
  }

  return [
    { scale: 540, crf: 34 },
    { scale: 480, crf: 36 }
  ];
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function mapPassProgress(passIndex: number, passCount: number, passRatio: number) {
  const encodeStart = 0.1;
  const encodeSpan = 0.9;
  const slice = encodeSpan / Math.max(1, passCount);
  return clamp01(encodeStart + passIndex * slice + clamp01(passRatio) * slice);
}

export async function compressVideoForUpload(
  file: File,
  maxBytes = MAX_MEDIA_UPLOAD_BYTES,
  onProgress?: (ratio: number) => void,
  signal?: AbortSignal
): Promise<File> {
  throwIfAborted(signal);

  if (!file.type.startsWith('video/')) {
    return file;
  }

  if (file.size <= maxBytes) {
    return file;
  }

  const onAbort = () => {
    abortActiveMediaCompression();
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  let currentPassIndex = 0;
  let passCount = 1;

  try {
    const ffmpeg = await getFfmpeg((ratio) => onProgress?.(clamp01(ratio)), signal);
    throwIfAborted(signal);

    const inputName = `input.${getVideoExtension(file)}`;
    const outputName = 'output.mp4';
    const plan = pickVideoEncodePlan(file.size, maxBytes);
    passCount = plan.length;

    ffmpeg.on('progress', ({ progress }) => {
      onProgress?.(mapPassProgress(currentPassIndex, passCount, progress));
    });

    onProgress?.(0.08);
    await ffmpeg.writeFile(inputName, await fetchFile(file));
    throwIfAborted(signal);
    onProgress?.(0.1);

    let smallest: File | null = null;

    for (let index = 0; index < plan.length; index += 1) {
      throwIfAborted(signal);
      currentPassIndex = index;
      const pass = plan[index];
      if (!pass) continue;
      const { scale, crf } = pass;
      onProgress?.(mapPassProgress(index, passCount, 0));

      await ffmpeg.exec([
        '-y',
        '-i',
        inputName,
        '-vf',
        `scale='min(${scale},iw)':-2`,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        String(crf),
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '64k',
        '-ac',
        '1',
        '-movflags',
        '+faststart',
        '-threads',
        '0',
        outputName
      ]);

      throwIfAborted(signal);
      onProgress?.(mapPassProgress(index, passCount, 1));

      const data = await ffmpeg.readFile(outputName);
      const bytes =
        data instanceof Uint8Array
          ? data
          : new TextEncoder().encode(String(data));
      // Copy into a fresh ArrayBuffer so BlobPart typing accepts it (TS 5.x / DOM).
      const payload = new Uint8Array(bytes.byteLength);
      payload.set(bytes);
      const blob = new Blob([payload.buffer], { type: 'video/mp4' });
      const compressed = new File([blob], replaceExtension(file.name, '.mp4'), {
        type: 'video/mp4',
        lastModified: Date.now()
      });

      if (!smallest || compressed.size < smallest.size) {
        smallest = compressed;
      }

      if (compressed.size <= maxBytes) {
        await ffmpeg.deleteFile(inputName).catch(() => undefined);
        await ffmpeg.deleteFile(outputName).catch(() => undefined);
        onProgress?.(1);
        return compressed;
      }
    }

    await ffmpeg.deleteFile(inputName).catch(() => undefined);
    await ffmpeg.deleteFile(outputName).catch(() => undefined);

    if (smallest && smallest.size <= maxBytes) {
      onProgress?.(1);
      return smallest;
    }

    throw new MediaCompressionError('الفيديو كبير جداً حتى بعد الضغط. جرّب فيديو أقصر أو بدقة أقل.');
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === 'MediaUploadCancelledError')) {
      throw new MediaUploadCancelledError();
    }
    throw error;
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function prepareMediaForUpload(
  file: File,
  options?: { onCompressProgress?: (ratio: number) => void; signal?: AbortSignal }
): Promise<File> {
  throwIfAborted(options?.signal);

  if (file.type.startsWith('video/')) {
    return compressVideoForUpload(file, MAX_MEDIA_UPLOAD_BYTES, options?.onCompressProgress, options?.signal);
  }

  if (file.type.startsWith('image/')) {
    return compressImageForUpload(file, MAX_MEDIA_UPLOAD_BYTES, options?.signal);
  }

  if (file.size > MAX_MEDIA_UPLOAD_BYTES) {
    throw new MediaCompressionError('File is too large');
  }

  return file;
}
