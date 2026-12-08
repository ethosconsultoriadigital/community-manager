import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Logger } from '@nestjs/common';
import sharp from 'sharp';
import { findFfmpegBinary } from '../../ai/video-composition/ffmpeg-bin';

const logger = new Logger('ParrillaSemanalMedia');

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
const PREVIEW_MAX_SIDE = 900;

export type MediaPreview = {
  dataUrl: string;
  width: number;
  height: number;
};

async function compress(buffer: Buffer): Promise<MediaPreview | null> {
  try {
    const { data, info } = await sharp(buffer)
      .rotate()
      .resize({
        width: PREVIEW_MAX_SIDE,
        height: PREVIEW_MAX_SIDE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 76, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return {
      dataUrl: `data:image/jpeg;base64,${data.toString('base64')}`,
      width: info.width,
      height: info.height,
    };
  } catch (error) {
    logger.warn(`No se pudo comprimir la imagen: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

async function downloadImage(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;
    return buffer;
  } catch (error) {
    logger.warn(`No se pudo descargar la imagen: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

export async function imagePreview(url: string): Promise<MediaPreview | null> {
  const buffer = await downloadImage(url);
  return buffer ? compress(buffer) : null;
}

function extractFrame(ffmpeg: string, file: string, seek: string): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const child = spawn(
      ffmpeg,
      [
        '-v', 'error',
        '-ss', seek,
        '-i', file,
        '-frames:v', '1',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-q:v', '3',
        'pipe:1',
      ],
      { stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const chunks: Buffer[] = [];
    let size = 0;
    const timer = setTimeout(() => child.kill('SIGKILL'), 25_000);
    child.stdout.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_IMAGE_BYTES) chunks.push(chunk);
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on('close', () => {
      clearTimeout(timer);
      resolve(size > 0 && size <= MAX_IMAGE_BYTES ? Buffer.concat(chunks) : null);
    });
  });
}

/**
 * Descarga el video a un archivo temporal (ffmpeg-static se cae al abrir URLs https
 * por su cuenta; con archivo local funciona siempre).
 */
async function downloadVideoToFile(url: string, file: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok || !res.body) return false;
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > MAX_VIDEO_BYTES) return false;
    let received = 0;
    const source = Readable.fromWeb(res.body as never);
    source.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received > MAX_VIDEO_BYTES) source.destroy(new Error('video demasiado grande'));
    });
    await pipeline(source, createWriteStream(file));
    return true;
  } catch (error) {
    logger.warn(`No se pudo descargar el video: ${error instanceof Error ? error.message : error}`);
    return false;
  }
}

/** Un fotograma de un video (ffmpeg). Devuelve null si no se puede. */
export async function videoFramePreview(url: string): Promise<MediaPreview | null> {
  const ffmpeg = await findFfmpegBinary();
  if (!ffmpeg) {
    logger.warn('ffmpeg no disponible: la parrilla mostrará un marcador en lugar del video');
    return null;
  }
  const dir = await mkdtemp(join(tmpdir(), 'parrilla-'));
  try {
    const file = join(dir, 'video.mp4');
    if (!(await downloadVideoToFile(url, file))) return null;
    // 0.5 s evita el primer cuadro negro; en videos muy cortos se reintenta desde el inicio.
    const frame =
      (await extractFrame(ffmpeg, file, '0.5')) ?? (await extractFrame(ffmpeg, file, '0'));
    return frame ? compress(frame) : null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Logo del cliente tal cual (sin alterarlo) si pesa poco; si no, se reduce de tamaño. */
export async function logoDataUrl(url: string): Promise<string | null> {
  const buffer = await downloadImage(url);
  if (!buffer) return null;
  try {
    const meta = await sharp(buffer).metadata();
    const mime =
      meta.format === 'png'
        ? 'image/png'
        : meta.format === 'webp'
          ? 'image/webp'
          : meta.format === 'gif'
            ? 'image/gif'
            : 'image/jpeg';
    if (buffer.length <= 1_500_000) {
      return `data:${mime};base64,${buffer.toString('base64')}`;
    }
    const resized = await sharp(buffer)
      .resize({ width: 600, withoutEnlargement: true })
      .png()
      .toBuffer();
    return `data:image/png;base64,${resized.toString('base64')}`;
  } catch {
    return null;
  }
}
