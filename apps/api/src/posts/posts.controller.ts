import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  BadRequestException,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { ApprovalsRepository, PostsRepository, PostsValidationError } from '@cm/db';
import type { AuthUser } from '@cm/shared';
import { ClientAccessService } from '../access/client-access.service';
import { filterRowsByClientIds, scopeToClientFilter } from '../access/scope-filters';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CurrentUser } from '../common/current-user.decorator';
import { AabSheetWriteBackService } from '../content-sources/aab-sheet-writeback.service';
import { AAB_NO_STORY_IMAGE_MESSAGE, isSuppliedStoryAsset } from '../platforms/meta/story-asset';
import { PublishQueueService } from '../jobs/publish-queue.service';
import { MAX_VIDEO_BYTES } from '../media/media.constants';
import { MediaValidationError } from '../media/media-validation';
import { MediaUploadService } from '../media/media-upload.service';
import { ApprovalsParrillaService } from './approvals-parrilla.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ParrillaSemanalService } from './parrilla-semanal/parrilla-semanal.service';

class CreatePostDto {
  clientId!: string;
  caption?: string;
  hashtags?: string[];
  socialAccountIds!: string[];
  videoFormat?: 'feed' | 'reel' | null;
  alsoPublishAsStory?: boolean;
  placeId?: string | null;
  placeName?: string | null;
}

class UpdatePostDto {
  caption?: string;
  hashtags?: string[];
  socialAccountIds?: string[];
  videoFormat?: 'feed' | 'reel' | null;
  alsoPublishAsStory?: boolean;
  placeId?: string | null;
  placeName?: string | null;
}

class SchedulePostDto {
  scheduledAt!: string;
}

class RejectPostDto {
  comment?: string;
}

class ApprovalsParrillaDto {
  clientId!: string;
  postIds!: string[];
}

class ParrillaSemanalDto {
  clientId!: string;
  /** Lunes de la semana (AAAA-MM-DD); cualquier día se ajusta a su lunes. */
  weekStart!: string;
}

@Controller('posts')
@UseGuards(JwtAuthGuard)
export class PostsController {
  constructor(
    private readonly posts: PostsRepository,
    private readonly approvals: ApprovalsRepository,
    private readonly publishQueue: PublishQueueService,
    private readonly mediaUpload: MediaUploadService,
    private readonly clientAccess: ClientAccessService,
    private readonly approvalsParrilla: ApprovalsParrillaService,
    private readonly parrillaSemanal: ParrillaSemanalService,
    private readonly aabWriteBack: AabSheetWriteBackService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: CreatePostDto) {
    await this.clientAccess.assertClientAccess(user, body.clientId);
    try {
      return await this.posts.create(user.agencyId, user.id, body);
    } catch (error) {
      if (error instanceof PostsValidationError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post('approvals-parrilla/pdf')
  @UseGuards(RolesGuard)
  @Roles('manager', 'admin', 'owner')
  async approvalsParrillaPdf(
    @CurrentUser() user: AuthUser,
    @Body() body: ApprovalsParrillaDto,
    @Res() res: Response,
  ) {
    if (!body.clientId?.trim()) {
      throw new BadRequestException('clientId es obligatorio');
    }
    await this.clientAccess.assertClientAccess(user, body.clientId.trim());
    const postIds = Array.isArray(body.postIds) ? body.postIds : [];

    try {
      const pdf = await this.approvalsParrilla.generatePdf({
        agencyId: user.agencyId,
        clientId: body.clientId.trim(),
        postIds,
      });
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="parrilla-aprobacion-${stamp}.pdf"`,
      );
      res.send(pdf);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw error;
    }
  }

  /**
   * Parrilla semanal de un cliente: todas sus publicaciones con fecha en la semana
   * (pendientes, aprobadas, programadas, publicadas o con error), una página por
   * publicación, en PDF horizontal 16:9.
   */
  @Post('parrilla-semanal/pdf')
  @UseGuards(RolesGuard)
  @Roles('manager', 'admin', 'owner')
  async parrillaSemanalPdf(
    @CurrentUser() user: AuthUser,
    @Body() body: ParrillaSemanalDto,
    @Res() res: Response,
  ) {
    if (!body.clientId?.trim()) {
      throw new BadRequestException('clientId es obligatorio');
    }
    if (!body.weekStart?.trim()) {
      throw new BadRequestException('weekStart es obligatorio (AAAA-MM-DD)');
    }
    await this.clientAccess.assertClientAccess(user, body.clientId.trim());

    const { pdf, filename } = await this.parrillaSemanal.generatePdf({
      agencyId: user.agencyId,
      clientId: body.clientId.trim(),
      weekStart: body.weekStart.trim(),
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdf);
  }

  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query('clientId') clientId?: string,
    @Query('withMetrics') withMetrics?: string,
  ) {
    const scope = await this.clientAccess.resolveListScope(user, clientId);
    if (scope.mode === 'none') return [];
    const { clientId: filter, clientIds } = scopeToClientFilter(scope);
    const posts = await this.posts.findAll(user.agencyId, filter, {
      withMetrics: withMetrics === '1' || withMetrics === 'true',
    });
    if (clientIds) return filterRowsByClientIds(posts, clientIds);
    return posts;
  }

  @Get(':id')
  async findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.getPostOrThrow(user, id);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: UpdatePostDto,
  ) {
    const existing = await this.getPostOrThrow(user, id);
    if (
      body.alsoPublishAsStory === true &&
      !existing.media_assets?.some((asset) => isSuppliedStoryAsset(asset)) &&
      (await this.aabWriteBack.isAabPost(user.agencyId, id))
    ) {
      throw new BadRequestException(AAB_NO_STORY_IMAGE_MESSAGE);
    }
    try {
      const post = await this.posts.update(user.agencyId, id, body);
      if (!post) throw new NotFoundException('Post no encontrado');
      return post;
    } catch (error) {
      if (error instanceof PostsValidationError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post(':id/duplicate')
  async duplicate(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.getPostOrThrow(user, id);
    try {
      const post = await this.posts.duplicate(user.agencyId, id, user.id);
      if (!post) throw new NotFoundException('Post no encontrado');
      return post;
    } catch (error) {
      if (error instanceof PostsValidationError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post(':id/media')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_VIDEO_BYTES },
    }),
  )
  async uploadMedia(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    await this.getPostOrThrow(user, id);
    try {
      return await this.mediaUpload.uploadToPost(user.agencyId, id, file);
    } catch (error) {
      if (error instanceof MediaValidationError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post(':id/submit-for-approval')
  @UseGuards(RolesGuard)
  @Roles('manager', 'admin', 'owner')
  async submitForApproval(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.getPostOrThrow(user, id);
    try {
      const post = await this.posts.submitForApproval(user.agencyId, id);
      if (!post) throw new NotFoundException('Post no encontrado');
      this.notifications?.postSubmittedForApproval(user.agencyId, post, user.id);
      return post;
    } catch (error) {
      if (error instanceof PostsValidationError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post(':id/approve')
  @UseGuards(RolesGuard)
  @Roles('manager', 'admin', 'owner')
  async approve(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.getPostOrThrow(user, id);
    const approval = await this.approvals.approveLatest(user.agencyId, id, user.id);
    if (!approval) {
      throw new BadRequestException('No hay solicitud de aprobación pendiente');
    }

    const post = await this.posts.markApproved(user.agencyId, id);
    if (!post) throw new NotFoundException('Post no encontrado');
    this.notifications?.postApproved(user.agencyId, post, user.id);
    return post;
  }

  @Post(':id/reject')
  @UseGuards(RolesGuard)
  @Roles('manager', 'admin', 'owner')
  async reject(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: RejectPostDto,
  ) {
    await this.getPostOrThrow(user, id);
    const approval = await this.approvals.rejectLatest(
      user.agencyId,
      id,
      user.id,
      body.comment,
    );
    if (!approval) {
      throw new BadRequestException('No hay solicitud de aprobación pendiente');
    }

    const post = await this.posts.markRejected(user.agencyId, id);
    if (!post) throw new NotFoundException('Post no encontrado');
    this.notifications?.postRejected(user.agencyId, post, user.id, body.comment);
    try {
      await this.aabWriteBack.notifyFromPost(user.agencyId, id);
    } catch {
      // El rechazo ya quedó. El siguiente sync reintenta el sheet.
    }
    return post;
  }

  @Post(':id/schedule')
  @UseGuards(RolesGuard)
  @Roles('manager', 'admin', 'owner')
  async schedule(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: SchedulePostDto,
  ) {
    await this.getPostOrThrow(user, id);
    const scheduledAt = new Date(body.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('scheduledAt debe ser una fecha ISO válida');
    }

    try {
      const post = await this.posts.schedule(user.agencyId, id, scheduledAt);
      if (!post) throw new NotFoundException('Post no encontrado');

      await this.publishQueue.removePostJob(id);
      await this.publishQueue.enqueuePost(user.agencyId, id, scheduledAt);
      return post;
    } catch (error) {
      if (error instanceof PostsValidationError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post(':id/unschedule')
  @UseGuards(RolesGuard)
  @Roles('manager', 'admin', 'owner')
  async unschedule(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.getPostOrThrow(user, id);
    try {
      const post = await this.posts.unschedule(user.agencyId, id);
      if (!post) throw new NotFoundException('Post no encontrado');
      await this.publishQueue.removePostJob(id);
      return post;
    } catch (error) {
      if (error instanceof PostsValidationError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const post = await this.getPostOrThrow(user, id);
    if (post.status === 'scheduled') {
      await this.publishQueue.removePostJob(id);
    }
    const deleted = await this.posts.delete(user.agencyId, id);
    if (!deleted) throw new NotFoundException('Post no encontrado');
    return { deleted: true };
  }

  private async getPostOrThrow(user: AuthUser, id: string) {
    const post = await this.posts.findById(user.agencyId, id);
    if (!post) throw new NotFoundException('Post no encontrado');
    try {
      await this.clientAccess.assertPostAccess(user, post);
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw new NotFoundException('Post no encontrado');
      }
      throw error;
    }
    return post;
  }
}
