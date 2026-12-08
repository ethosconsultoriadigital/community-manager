import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ClientsRepository, PostsRepository } from '@cm/db';
import { isSuppliedStoryAsset } from '../../platforms/meta/story-asset';
import { renderHtmlToPdf } from '../parrilla/html-to-pdf';
import { imagePreview, logoDataUrl, videoFramePreview, type MediaPreview } from './media-preview';
import {
  buildParrillaSemanalHtml,
  type ParrillaSlideView,
  type SlideStatusTone,
} from './parrilla-semanal.template';
import {
  isWeekend,
  localYmd,
  longDateLabel,
  resolveWeek,
  timeLabel,
  weekRangeLabel,
} from './week-range';

type WeeklyPost = Awaited<ReturnType<PostsRepository['findForWeeklyGrid']>>[number];

export const PARRILLA_SEMANAL_MAX_POSTS = 80;

const PLATFORM_LABEL: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  threads: 'Threads',
  tiktok: 'TikTok',
  x: 'X',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
};

const STATUS_VIEW: Record<string, { label: string; tone: SlideStatusTone }> = {
  pending_approval: { label: 'Pendiente de aprobación', tone: 'pending' },
  approved: { label: 'Aprobado', tone: 'approved' },
  scheduled: { label: 'Programado', tone: 'scheduled' },
  publishing: { label: 'Publicando', tone: 'scheduled' },
  published: { label: 'Publicado', tone: 'published' },
  failed: { label: 'Con error', tone: 'failed' },
};

function postDate(post: WeeklyPost): Date | null {
  return post.scheduled_at ?? post.published_at ?? null;
}

function brandLogoUrl(brand: unknown): string | null {
  if (!brand || typeof brand !== 'object') return null;
  const record = brand as Record<string, unknown>;
  // Se prefiere el logo para fondo claro; el de fondo oscuro suele ser blanco y no se vería.
  for (const key of ['logoLightUrl', 'logoUrl']) {
    const value = record[key];
    if (typeof value === 'string' && /^https?:\/\//i.test(value.trim())) return value.trim();
  }
  return null;
}

@Injectable()
export class ParrillaSemanalService {
  private readonly logger = new Logger(ParrillaSemanalService.name);

  constructor(
    private readonly posts: PostsRepository,
    private readonly clients: ClientsRepository,
  ) {}

  async generatePdf(options: {
    agencyId: string;
    clientId: string;
    weekStart: string;
  }): Promise<{ pdf: Buffer; filename: string }> {
    const week = resolveWeek(options.weekStart ?? '');
    if (!week) {
      throw new BadRequestException('weekStart debe tener formato AAAA-MM-DD');
    }

    const client = await this.clients.findById(options.agencyId, options.clientId);
    if (!client) throw new BadRequestException('Cliente no encontrado');

    const rows = await this.posts.findForWeeklyGrid(
      options.agencyId,
      options.clientId,
      week.from,
      week.to,
      PARRILLA_SEMANAL_MAX_POSTS + 1,
    );
    if (rows.length === 0) {
      throw new BadRequestException(
        'Este cliente no tiene publicaciones con fecha en esa semana. Programa o aprueba con fecha y vuelve a intentar.',
      );
    }
    if (rows.length > PARRILLA_SEMANAL_MAX_POSTS) {
      throw new BadRequestException(
        `La semana tiene más de ${PARRILLA_SEMANAL_MAX_POSTS} publicaciones; el PDF admite hasta ${PARRILLA_SEMANAL_MAX_POSTS}.`,
      );
    }

    const posts = [...rows].sort(
      (a, b) =>
        (postDate(a)?.getTime() ?? 0) - (postDate(b)?.getTime() ?? 0) ||
        a.created_at.getTime() - b.created_at.getTime(),
    );

    const logoUrl = brandLogoUrl(client.brand);
    const [logo, previews] = await Promise.all([
      logoUrl ? logoDataUrl(logoUrl) : Promise.resolve(null),
      this.loadPreviews(posts),
    ]);

    const slides = posts.map((post, i) =>
      this.toSlide(post, previews[i] ?? null, client.name),
    );
    const hasWeekend = posts.some((post) => {
      const date = postDate(post);
      return date ? isWeekend(localYmd(date)) : false;
    });

    const html = buildParrillaSemanalHtml({
      clientName: client.name,
      logoDataUrl: logo,
      rangeLabel: weekRangeLabel(week.monday, hasWeekend),
      slides,
    });
    const pdf = await renderHtmlToPdf(html);
    this.logger.log(`Parrilla semanal PDF: ${slides.length} publicación(es)`);

    const pad = (n: number) => String(n).padStart(2, '0');
    const filename = `parrilla-semanal-${week.monday.y}-${pad(week.monday.m)}-${pad(week.monday.d)}.pdf`;
    return { pdf, filename };
  }

  private mainMedia(post: WeeklyPost) {
    const assets = (post.media_assets ?? []).filter((m) => !isSuppliedStoryAsset(m));
    const image = assets.find((m) => m.type === 'image' && m.storage_url);
    const video = assets.find((m) => m.type === 'video' && m.storage_url);
    // Si el post es de video (Reel), el video manda aunque tenga portada.
    if (post.video_format === 'reel' && video) return video;
    return image ?? video ?? null;
  }

  /** Vistas previas en tandas pequeñas para no saturar memoria/CPU del servidor. */
  private async loadPreviews(posts: WeeklyPost[]): Promise<(MediaPreview | null)[]> {
    const out: (MediaPreview | null)[] = new Array(posts.length).fill(null);
    const batch = 5;
    for (let start = 0; start < posts.length; start += batch) {
      await Promise.all(
        posts.slice(start, start + batch).map(async (post, offset) => {
          const media = this.mainMedia(post);
          if (!media?.storage_url) return;
          try {
            out[start + offset] =
              media.type === 'video'
                ? await videoFramePreview(media.storage_url)
                : await imagePreview(media.storage_url);
          } catch (error) {
            this.logger.warn(
              `Vista previa omitida (${post.id.slice(0, 8)}): ${error instanceof Error ? error.message : error}`,
            );
          }
        }),
      );
    }
    return out;
  }

  private toSlide(
    post: WeeklyPost,
    preview: MediaPreview | null,
    clientName: string,
  ): ParrillaSlideView {
    const date = postDate(post) ?? post.created_at;
    const media = this.mainMedia(post);
    const isVideo = media?.type === 'video';
    const w = preview?.width ?? media?.width ?? null;
    const h = preview?.height ?? media?.height ?? null;
    const ratio = w && h ? w / h : null; // ancho / alto
    const vertical = ratio !== null ? ratio <= 0.65 : false;
    const frame: 'instagram' | 'phone' =
      post.video_format === 'reel' || vertical ? 'phone' : 'instagram';
    const aspect = Math.min(1.91, Math.max(0.8, ratio ?? 1));

    const status = STATUS_VIEW[post.status] ?? { label: post.status, tone: 'pending' as const };

    const targets = post.post_targets ?? [];
    const networks = [
      ...new Set(
        targets.map((t) => {
          const platform =
            PLATFORM_LABEL[t.social_accounts.platform] ?? t.social_accounts.platform;
          const name = t.social_accounts.username?.trim();
          return name ? `${platform} · ${name.startsWith('@') ? name : `@${name}`}` : platform;
        }),
      ),
    ];
    const igTarget = targets.find((t) => t.social_accounts.platform === 'instagram');
    const named = igTarget ?? targets.find((t) => t.social_accounts.username?.trim());
    const rawHandle = named?.social_accounts.username?.trim();
    const handle = rawHandle ? rawHandle.replace(/^@/, '') : clientName;

    return {
      dateLabel: longDateLabel(date),
      timeLabel: timeLabel(date),
      handle,
      caption: (post.caption ?? '').trim(),
      hashtags: (post.hashtags ?? []).filter(Boolean),
      networks,
      statusLabel: status.label,
      statusTone: status.tone,
      imageDataUrl: preview?.dataUrl ?? null,
      isVideo,
      frame,
      aspect,
      formatLabel: this.formatLabel(post),
    };
  }

  private formatLabel(post: WeeklyPost): string {
    const assets = (post.media_assets ?? []).filter((m) => !isSuppliedStoryAsset(m));
    const images = assets.filter((m) => m.type === 'image').length;
    const parts: string[] = [];
    if (post.video_format === 'reel') parts.push('Reel');
    else if (assets.some((m) => m.type === 'video')) parts.push('Video');
    else if (images > 1) parts.push('Carrusel');
    else if (images === 1) parts.push('Imagen');
    else parts.push('Texto');
    if (post.also_publish_as_story) parts.push('+ Story');
    return parts.join(' ');
  }
}
