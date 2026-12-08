import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Logger,
  Post,
  Put,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { NotificationPreferencesRepository, PushSubscriptionsRepository } from '@cm/db';
import type { AuthUser } from '@cm/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import {
  isNotificationCategory,
  NOTIFICATION_CATEGORIES,
} from './notification-categories';
import { PushService } from './push.service';

function isMissingTable(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2021';
}

type SubscriptionBody = {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown } | null;
  subscription?: SubscriptionBody | null;
};

function readString(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  return v && v.length <= max ? v : null;
}

function readEndpoint(value: unknown): string | null {
  const endpoint = readString(value, 2048);
  if (!endpoint) return null;
  try {
    return new URL(endpoint).protocol === 'https:' ? endpoint : null;
  } catch {
    return null;
  }
}

/** Notificaciones push del usuario que inició sesión y sus preferencias. */
@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class PushController {
  private readonly logger = new Logger(PushController.name);

  constructor(
    private readonly push: PushService,
    private readonly subscriptions: PushSubscriptionsRepository,
    private readonly preferences: NotificationPreferencesRepository,
  ) {}

  @Get('push/public-key')
  publicKey() {
    return { enabled: this.push.enabled, publicKey: this.push.getPublicKey() };
  }

  @Post('push/subscribe')
  async subscribe(
    @CurrentUser() user: AuthUser,
    @Body() raw: SubscriptionBody,
    @Headers('user-agent') userAgent?: string,
  ) {
    if (!this.push.enabled) {
      throw new ServiceUnavailableException(
        'Las notificaciones push no están configuradas',
      );
    }
    const body = raw?.subscription ?? raw;
    const endpoint = readEndpoint(body?.endpoint);
    const p256dh = readString(body?.keys?.p256dh, 512);
    const auth = readString(body?.keys?.auth, 512);
    if (!endpoint || !p256dh || !auth) {
      throw new BadRequestException('Suscripción push inválida');
    }
    try {
      await this.subscriptions.upsert({
        userId: user.id,
        endpoint,
        p256dh,
        auth,
        userAgent: userAgent ? userAgent.slice(0, 300) : null,
      });
    } catch (error) {
      if (isMissingTable(error)) {
        throw new ServiceUnavailableException(
          'Las notificaciones push aún no están listas',
        );
      }
      throw error;
    }
    return { ok: true };
  }

  @Post('push/unsubscribe')
  async unsubscribe(
    @CurrentUser() user: AuthUser,
    @Body() body: { endpoint?: unknown },
  ) {
    const endpoint = readString(body?.endpoint, 2048);
    if (!endpoint) throw new BadRequestException('Falta el endpoint');
    try {
      return { removed: await this.subscriptions.removeForUser(user.id, endpoint) };
    } catch (error) {
      if (isMissingTable(error)) return { removed: 0 };
      throw error;
    }
  }

  /** Push de prueba a todos los dispositivos de quien lo pide (ignora preferencias). */
  @Post('push/test')
  async test(@CurrentUser() user: AuthUser) {
    if (!this.push.enabled) {
      throw new ServiceUnavailableException(
        'Las notificaciones push no están configuradas',
      );
    }
    const result = await this.push.sendToUser(
      user.id,
      {
        title: 'Prueba de notificaciones',
        body: 'Si ves este aviso, las notificaciones de este dispositivo funcionan.',
        link: '/notificaciones',
        type: 'test',
        tag: `test:${user.id}`,
      },
      { force: true },
    );
    return { ...result, enabled: true };
  }

  @Get('preferences')
  async getPreferences(@CurrentUser() user: AuthUser) {
    let rows: { type: string; in_app: boolean; push: boolean }[] = [];
    let devices = 0;
    try {
      [rows, devices] = await Promise.all([
        this.preferences.listForUser(user.id),
        this.subscriptions.countForUser(user.id),
      ]);
    } catch (error) {
      if (!isMissingTable(error)) {
        this.logger.warn(
          `preferences: ${error instanceof Error ? error.message : error}`,
        );
      }
    }
    const byType = new Map(rows.map((r) => [r.type, r]));
    return {
      pushEnabled: this.push.enabled,
      devices,
      categories: NOTIFICATION_CATEGORIES.map((c) => ({
        type: c.key,
        label: c.label,
        in_app: byType.get(c.key)?.in_app ?? true,
        push: byType.get(c.key)?.push ?? true,
      })),
    };
  }

  @Put('preferences')
  async putPreferences(
    @CurrentUser() user: AuthUser,
    @Body() body: { preferences?: unknown },
  ) {
    const list = Array.isArray(body?.preferences) ? body.preferences : null;
    if (!list || list.length === 0 || list.length > NOTIFICATION_CATEGORIES.length) {
      throw new BadRequestException('Preferencias inválidas');
    }
    const rows = list.map((item) => {
      const row = item as { type?: unknown; in_app?: unknown; push?: unknown };
      if (
        !isNotificationCategory(row?.type) ||
        typeof row.in_app !== 'boolean' ||
        typeof row.push !== 'boolean'
      ) {
        throw new BadRequestException('Preferencias inválidas');
      }
      return { type: row.type, in_app: row.in_app, push: row.push };
    });
    try {
      await this.preferences.upsertMany(user.id, rows);
    } catch (error) {
      if (isMissingTable(error)) {
        throw new ServiceUnavailableException('Las preferencias aún no están listas');
      }
      throw error;
    }
    return this.getPreferences(user);
  }
}
