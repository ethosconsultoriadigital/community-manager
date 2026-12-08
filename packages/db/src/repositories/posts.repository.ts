import type { post_status, Prisma, PrismaClient, target_status } from '@prisma/client';
import { scopedWhere } from '../tenant/tenant-scope';

export class PostsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PostsValidationError';
  }
}

export type CreatePostData = {
  clientId: string;
  caption?: string;
  hashtags?: string[];
  socialAccountIds: string[];
  contentSourceId?: string;
  videoFormat?: 'feed' | 'reel' | null;
  alsoPublishAsStory?: boolean;
  placeId?: string | null;
  placeName?: string | null;
};

export type UpdatePostData = {
  caption?: string;
  hashtags?: string[];
  socialAccountIds?: string[];
  videoFormat?: 'feed' | 'reel' | null;
  alsoPublishAsStory?: boolean;
  placeId?: string | null;
  placeName?: string | null;
};

const postTargetInclude = {
  social_accounts: {
    select: {
      id: true,
      platform: true,
      external_account_id: true,
      username: true,
      client_id: true,
    },
  },
} satisfies Prisma.post_targetsInclude;

const postInclude = {
  post_targets: {
    include: postTargetInclude,
  },
  media_assets: { orderBy: { position: 'asc' as const } },
} satisfies Prisma.postsInclude;

const postIncludeWithMetrics = {
  post_targets: {
    include: {
      ...postTargetInclude,
      post_insights: {
        select: { likes: true, comments: true, fetched_at: true },
      },
    },
  },
  media_assets: { orderBy: { position: 'asc' as const } },
} satisfies Prisma.postsInclude;

const publishInclude = {
  ...postInclude,
  media_assets: { orderBy: { position: 'asc' as const } },
  approvals: { where: { status: 'approved' as const }, take: 1 },
} satisfies Prisma.postsInclude;

export class PostsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findAll(agencyId: string, clientId?: string, options?: { withMetrics?: boolean }) {
    return this.prisma.posts.findMany({
      where: scopedWhere(agencyId, clientId ? { client_id: clientId } : undefined),
      orderBy: { created_at: 'desc' },
      include: options?.withMetrics ? postIncludeWithMetrics : postInclude,
    });
  }

  /**
   * Publicaciones de un cliente cuya fecha (scheduled_at, o published_at si no hay
   * fecha programada) cae en [from, to). Excluye borradores y archivadas.
   * Orden: fecha ascendente. Se usa para la parrilla semanal.
   */
  findForWeeklyGrid(agencyId: string, clientId: string, from: Date, to: Date, limit: number) {
    return this.prisma.posts.findMany({
      where: scopedWhere(agencyId, {
        client_id: clientId,
        status: {
          in: [
            'pending_approval',
            'approved',
            'scheduled',
            'publishing',
            'published',
            'failed',
          ] satisfies post_status[],
        },
        OR: [
          { scheduled_at: { gte: from, lt: to } },
          { scheduled_at: null, published_at: { gte: from, lt: to } },
        ],
      }),
      orderBy: [{ scheduled_at: 'asc' }, { published_at: 'asc' }, { created_at: 'asc' }],
      take: limit,
      include: postInclude,
    });
  }

  findById(agencyId: string, id: string) {
    return this.prisma.posts.findFirst({
      where: scopedWhere(agencyId, { id }),
      include: postInclude,
    });
  }

  findByIdForCanvaReturn(id: string) {
    return this.prisma.posts.findUnique({
      where: { id },
      select: { id: true, agency_id: true, status: true },
    });
  }

  async create(
    agencyId: string,
    createdBy: string | null,
    data: CreatePostData,
    status: post_status = 'draft',
  ) {
    if (!data.socialAccountIds.length) {
      throw new PostsValidationError('Debe indicar al menos un destino');
    }

    const client = await this.prisma.clients.findFirst({
      where: scopedWhere(agencyId, { id: data.clientId }),
    });
    if (!client) {
      throw new PostsValidationError('Cliente no encontrado');
    }

    await this.assertSocialAccountsBelongToClient(
      agencyId,
      data.clientId,
      data.socialAccountIds,
    );

    return this.prisma.$transaction(async (tx) => {
      const post = await tx.posts.create({
        data: {
          caption: data.caption,
          hashtags: data.hashtags ?? [],
          video_format: data.videoFormat ?? null,
          also_publish_as_story: data.alsoPublishAsStory ?? false,
          place_id: data.placeId ?? null,
          place_name: data.placeName ?? null,
          status,
          agencies: { connect: { id: agencyId } },
          clients: { connect: { id: data.clientId } },
          ...(data.contentSourceId
            ? { content_sources: { connect: { id: data.contentSourceId } } }
            : {}),
          ...(createdBy ? { users: { connect: { id: createdBy } } } : {}),
        },
      });

      await tx.post_targets.createMany({
        data: data.socialAccountIds.map((socialAccountId) => ({
          post_id: post.id,
          social_account_id: socialAccountId,
        })),
      });

      return tx.posts.findFirstOrThrow({
        where: { id: post.id },
        include: postInclude,
      });
    });
  }

  /**
   * Copia caption, hashtags, lugar, formato, destinos activos y media (mismas URLs)
   * a un nuevo post en borrador. No copia aprobación, programación ni publicación.
   */
  async duplicate(agencyId: string, id: string, createdBy: string | null) {
    const source = await this.findById(agencyId, id);
    if (!source) return null;

    const candidateIds = [
      ...new Set(source.post_targets.map((t) => t.social_account_id)),
    ];
    if (!candidateIds.length) {
      throw new PostsValidationError(
        'El post original no tiene destinos para duplicar',
      );
    }

    const activeAccounts = await this.prisma.social_accounts.findMany({
      where: scopedWhere(agencyId, {
        id: { in: candidateIds },
        client_id: source.client_id,
        is_active: true,
      }),
      select: { id: true },
    });
    const socialAccountIds = activeAccounts.map((a) => a.id);
    if (!socialAccountIds.length) {
      throw new PostsValidationError(
        'Ningún destino del post original está activo; reconecta una cuenta e inténtalo de nuevo',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const post = await tx.posts.create({
        data: {
          caption: source.caption,
          hashtags: source.hashtags ?? [],
          video_format: source.video_format,
          also_publish_as_story: source.also_publish_as_story,
          place_id: source.place_id,
          place_name: source.place_name,
          status: 'draft',
          agencies: { connect: { id: agencyId } },
          clients: { connect: { id: source.client_id } },
          ...(createdBy ? { users: { connect: { id: createdBy } } } : {}),
        },
      });

      await tx.post_targets.createMany({
        data: socialAccountIds.map((socialAccountId) => ({
          post_id: post.id,
          social_account_id: socialAccountId,
        })),
      });

      if (source.media_assets.length) {
        await tx.media_assets.createMany({
          data: source.media_assets.map((asset) => ({
            agency_id: agencyId,
            post_id: post.id,
            type: asset.type,
            source: asset.source,
            storage_url: asset.storage_url,
            width: asset.width,
            height: asset.height,
            position: asset.position,
          })),
        });
      }

      return tx.posts.findFirstOrThrow({
        where: { id: post.id },
        include: postInclude,
      });
    });
  }

  async update(agencyId: string, id: string, data: UpdatePostData) {
    const existing = await this.findById(agencyId, id);
    if (!existing) return null;

    if (data.socialAccountIds !== undefined) {
      if (!data.socialAccountIds.length) {
        throw new PostsValidationError('Debe indicar al menos un destino');
      }
      await this.assertSocialAccountsBelongToClient(
        agencyId,
        existing.client_id,
        data.socialAccountIds,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.posts.updateMany({
        where: scopedWhere(agencyId, { id }),
        data: {
          ...(data.caption !== undefined ? { caption: data.caption } : {}),
          ...(data.hashtags !== undefined ? { hashtags: data.hashtags } : {}),
          ...(data.videoFormat !== undefined ? { video_format: data.videoFormat } : {}),
          ...(data.alsoPublishAsStory !== undefined
            ? { also_publish_as_story: data.alsoPublishAsStory }
            : {}),
          ...(data.placeId !== undefined ? { place_id: data.placeId } : {}),
          ...(data.placeName !== undefined ? { place_name: data.placeName } : {}),
          updated_at: new Date(),
        },
      });

      if (data.socialAccountIds !== undefined) {
        await tx.post_targets.deleteMany({ where: { post_id: id } });
        await tx.post_targets.createMany({
          data: data.socialAccountIds.map((socialAccountId) => ({
            post_id: id,
            social_account_id: socialAccountId,
          })),
        });
      }

      return tx.posts.findFirst({
        where: scopedWhere(agencyId, { id }),
        include: postInclude,
      });
    });
  }

  async delete(agencyId: string, id: string) {
    const result = await this.prisma.posts.deleteMany({
      where: scopedWhere(agencyId, { id }),
    });
    return result.count > 0;
  }

  /**
   * Borra posts pending_approval en lote.
   * Marca source_items enlazados como rejected para que el sync del Radar no los vuelva a promover.
   */
  async deleteManyPendingApproval(
    agencyId: string,
    options: {
      clientId?: string;
      /** Solo posts creados desde una fuente (Radar/Sheets). */
      radarOnly?: boolean;
      ids?: string[];
    } = {},
  ): Promise<number> {
    if (options.ids !== undefined && options.ids.length === 0) return 0;

    const where = scopedWhere(agencyId, {
      status: 'pending_approval' as const,
      ...(options.clientId ? { client_id: options.clientId } : {}),
      ...(options.radarOnly ? { content_source_id: { not: null } } : {}),
      ...(options.ids !== undefined ? { id: { in: options.ids } } : {}),
    });

    const rows = await this.prisma.posts.findMany({
      where,
      select: { id: true },
    });
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return 0;

    await this.prisma.$transaction(async (tx) => {
      await tx.source_items.updateMany({
        where: { agency_id: agencyId, post_id: { in: ids } },
        data: { status: 'rejected' },
      });
      await tx.posts.deleteMany({
        where: { agency_id: agencyId, id: { in: ids } },
      });
    });

    return ids.length;
  }

  async submitForApproval(agencyId: string, id: string) {
    const post = await this.findById(agencyId, id);
    if (!post) return null;
    if (!['draft', 'pending_approval'].includes(post.status)) {
      throw new PostsValidationError(
        'Solo se pueden enviar a aprobación posts en borrador',
      );
    }

    await this.prisma.posts.updateMany({
      where: scopedWhere(agencyId, { id }),
      data: { status: 'pending_approval', updated_at: new Date() },
    });

    const latest = await this.prisma.approvals.findFirst({
      where: { post_id: id, status: 'pending' },
      orderBy: { created_at: 'desc' },
    });
    if (!latest) {
      await this.prisma.approvals.create({
        data: { post_id: id, status: 'pending' },
      });
    }

    return this.findById(agencyId, id);
  }

  async markApproved(agencyId: string, id: string) {
    const updated = await this.prisma.posts.updateMany({
      where: {
        agency_id: agencyId,
        id,
        status: 'pending_approval',
      },
      data: { status: 'approved', updated_at: new Date() },
    });
    if (updated.count === 0) return null;
    return this.findById(agencyId, id);
  }

  async markRejected(agencyId: string, id: string) {
    const updated = await this.prisma.posts.updateMany({
      where: {
        agency_id: agencyId,
        id,
        status: 'pending_approval',
      },
      data: { status: 'draft', updated_at: new Date() },
    });
    if (updated.count === 0) return null;
    return this.findById(agencyId, id);
  }

  async unschedule(agencyId: string, id: string) {
    const post = await this.findById(agencyId, id);
    if (!post) return null;

    if (post.status !== 'scheduled') {
      throw new PostsValidationError('Solo se puede desprogramar un post programado');
    }

    await this.prisma.posts.updateMany({
      where: scopedWhere(agencyId, { id }),
      data: {
        status: 'approved',
        scheduled_at: null,
        updated_at: new Date(),
      },
    });

    return this.findById(agencyId, id);
  }

  /** Vuelve un post fallido a aprobado y reinicia destinos con error para reintentar. */
  async resetFailedForRetry(agencyId: string, id: string) {
    const post = await this.findById(agencyId, id);
    if (!post) return null;

    if (!['failed', 'publishing'].includes(post.status)) {
      throw new PostsValidationError('El post no está en estado de error');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.posts.updateMany({
        where: scopedWhere(agencyId, { id }),
        data: {
          status: 'approved',
          scheduled_at: null,
          updated_at: new Date(),
        },
      });
      await tx.post_targets.updateMany({
        where: { post_id: id, status: 'failed' },
        data: {
          status: 'pending',
          error_message: null,
          story_status: null,
          story_error_message: null,
        },
      });
    });

    return this.findById(agencyId, id);
  }

  async schedule(agencyId: string, id: string, scheduledAt: Date) {
    const post = await this.findById(agencyId, id);
    if (!post) return null;

    if (post.status === 'failed' || post.status === 'publishing') {
      await this.resetFailedForRetry(agencyId, id);
    } else if (!['approved', 'scheduled'].includes(post.status)) {
      throw new PostsValidationError('El post debe estar aprobado para programarlo');
    }

    const approval = await this.prisma.approvals.findFirst({
      where: {
        post_id: id,
        status: 'approved',
        posts: scopedWhere(agencyId, { id }),
      },
    });
    if (!approval) {
      throw new PostsValidationError('Se requiere una aprobación humana previa');
    }

    if (scheduledAt.getTime() <= Date.now()) {
      throw new PostsValidationError('La fecha de programación debe ser futura');
    }

    await this.prisma.posts.updateMany({
      where: scopedWhere(agencyId, { id }),
      data: {
        status: 'scheduled',
        scheduled_at: scheduledAt,
        updated_at: new Date(),
      },
    });

    return this.findById(agencyId, id);
  }

  findDueForPublish(before: Date) {
    return this.prisma.posts.findMany({
      where: {
        status: 'scheduled',
        scheduled_at: { lte: before },
        approvals: { some: { status: 'approved' } },
      },
      select: { id: true, agency_id: true, scheduled_at: true },
      orderBy: { scheduled_at: 'asc' },
    });
  }

  findForPublish(agencyId: string, id: string) {
    return this.prisma.posts.findFirst({
      where: scopedWhere(agencyId, { id }),
      include: publishInclude,
    });
  }

  async markPublishing(agencyId: string, id: string) {
    await this.prisma.posts.updateMany({
      where: scopedWhere(agencyId, { id }),
      data: { status: 'publishing', updated_at: new Date() },
    });
  }

  async updateTargetStatus(
    agencyId: string,
    postId: string,
    targetId: string,
    data: {
      status: target_status;
      platformPostId?: string | null;
      errorMessage?: string | null;
      incrementAttempts?: boolean;
      storyPlatformPostId?: string | null;
      storyStatus?: string | null;
      storyErrorMessage?: string | null;
    },
  ) {
    const target = await this.prisma.post_targets.findFirst({
      where: {
        id: targetId,
        post_id: postId,
        posts: scopedWhere(agencyId, { id: postId }),
      },
    });
    if (!target) return null;

    return this.prisma.post_targets.update({
      where: { id: targetId },
      data: {
        status: data.status,
        ...(data.platformPostId !== undefined
          ? { platform_post_id: data.platformPostId }
          : {}),
        ...(data.errorMessage !== undefined ? { error_message: data.errorMessage } : {}),
        ...(data.storyPlatformPostId !== undefined
          ? { story_platform_post_id: data.storyPlatformPostId }
          : {}),
        ...(data.storyStatus !== undefined ? { story_status: data.storyStatus } : {}),
        ...(data.storyErrorMessage !== undefined
          ? { story_error_message: data.storyErrorMessage }
          : {}),
        ...(data.status === 'published' ? { published_at: new Date() } : {}),
        ...(data.incrementAttempts ? { attempts: { increment: 1 } } : {}),
      },
    });
  }

  async refreshAggregateStatus(agencyId: string, id: string) {
    const post = await this.findById(agencyId, id);
    if (!post?.post_targets.length) return null;

    const statuses = post.post_targets.map((t) => t.status);
    let status: post_status = 'publishing';

    if (statuses.every((s) => s === 'published')) {
      status = 'published';
    } else if (statuses.every((s) => s === 'failed')) {
      status = 'failed';
    } else if (statuses.some((s) => s === 'published')) {
      status = 'published';
    } else if (statuses.some((s) => s === 'publishing' || s === 'pending')) {
      status = 'publishing';
    }

    await this.prisma.posts.updateMany({
      where: scopedWhere(agencyId, { id }),
      data: {
        status,
        ...(status === 'published' ? { published_at: new Date() } : {}),
        updated_at: new Date(),
      },
    });

    return this.findById(agencyId, id);
  }

  private async assertSocialAccountsBelongToClient(
    agencyId: string,
    clientId: string,
    socialAccountIds: string[],
  ) {
    const uniqueIds = [...new Set(socialAccountIds)];
    const accounts = await this.prisma.social_accounts.findMany({
      where: scopedWhere(agencyId, {
        id: { in: uniqueIds },
        client_id: clientId,
        is_active: true,
      }),
      select: { id: true },
    });

    if (accounts.length !== uniqueIds.length) {
      throw new PostsValidationError(
        'Uno o más destinos no pertenecen al cliente o no están activos',
      );
    }
  }
}
