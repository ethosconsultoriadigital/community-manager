import {
  Controller,
  Get,
  Logger,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { NotificationsRepository } from '@cm/db';
import type { AuthUser } from '@cm/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';

const MAX_PAGE_SIZE = 50;

function isMissingTable(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2021';
}

/** Avisos del usuario que inició sesión (cada quien ve solo los suyos). */
@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  private readonly logger = new Logger(NotificationsController.name);

  constructor(private readonly repo: NotificationsRepository) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    const page = Math.max(1, Number.parseInt(pageRaw ?? '1', 10) || 1);
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Number.parseInt(pageSizeRaw ?? '20', 10) || 20),
    );
    try {
      const result = await this.repo.list(user.agencyId, user.id, {
        skip: (page - 1) * pageSize,
        take: pageSize,
        unreadOnly: unreadOnly === '1' || unreadOnly === 'true',
      });
      return { ...result, page, pageSize };
    } catch (error) {
      if (isMissingTable(error)) {
        return { items: [], total: 0, unreadCount: 0, page, pageSize };
      }
      throw error;
    }
  }

  /** Solo el contador (para la campanita; consulta muy ligera). */
  @Get('unread-count')
  async unreadCount(@CurrentUser() user: AuthUser) {
    try {
      return { unreadCount: await this.repo.countUnread(user.agencyId, user.id) };
    } catch (error) {
      if (isMissingTable(error)) return { unreadCount: 0 };
      this.logger.warn(
        `unread-count: ${error instanceof Error ? error.message : error}`,
      );
      return { unreadCount: 0 };
    }
  }

  @Post('read-all')
  async readAll(@CurrentUser() user: AuthUser) {
    try {
      const updated = await this.repo.markAllRead(user.agencyId, user.id);
      return { updated };
    } catch (error) {
      if (isMissingTable(error)) return { updated: 0 };
      throw error;
    }
  }

  @Post(':id/read')
  async read(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id))
      throw new NotFoundException('Aviso no encontrado');
    try {
      const updated = await this.repo.markRead(user.agencyId, user.id, id);
      return { ok: true, updated };
    } catch (error) {
      if (isMissingTable(error)) return { ok: true, updated: false };
      throw error;
    }
  }
}
