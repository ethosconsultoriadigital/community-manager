import type { PrismaClient } from '@prisma/client';

export type PushSubscriptionInput = {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
};

export type PushSubscriptionRecord = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

/** Suscripciones Web Push (una por navegador/dispositivo). */
export class PushSubscriptionsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Guarda o actualiza la suscripción. Si el endpoint ya existía (p. ej. otro usuario
   * en el mismo navegador), pasa a ser del usuario actual.
   */
  upsert(data: PushSubscriptionInput) {
    return this.prisma.push_subscriptions.upsert({
      where: { endpoint: data.endpoint },
      create: {
        user_id: data.userId,
        endpoint: data.endpoint,
        p256dh: data.p256dh,
        auth: data.auth,
        user_agent: data.userAgent ?? null,
      },
      update: {
        user_id: data.userId,
        p256dh: data.p256dh,
        auth: data.auth,
        user_agent: data.userAgent ?? null,
      },
      select: { id: true },
    });
  }

  listForUser(userId: string): Promise<PushSubscriptionRecord[]> {
    return this.prisma.push_subscriptions.findMany({
      where: { user_id: userId },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
      orderBy: { created_at: 'desc' },
      take: 20,
    });
  }

  countForUser(userId: string) {
    return this.prisma.push_subscriptions.count({ where: { user_id: userId } });
  }

  /** Quita la suscripción de ese usuario (solo la suya). */
  async removeForUser(userId: string, endpoint: string) {
    const r = await this.prisma.push_subscriptions.deleteMany({
      where: { user_id: userId, endpoint },
    });
    return r.count;
  }

  /** Borra una suscripción que el servicio push reportó como vencida (404/410). */
  async removeById(id: string) {
    const r = await this.prisma.push_subscriptions.deleteMany({ where: { id } });
    return r.count;
  }

  async touch(id: string) {
    await this.prisma.push_subscriptions.updateMany({
      where: { id },
      data: { last_used_at: new Date() },
    });
  }
}

export type NotificationPreferenceRow = {
  type: string;
  in_app: boolean;
  push: boolean;
};

/** Preferencias por categoría de aviso. Sin fila = todo activado. */
export class NotificationPreferencesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  listForUser(userId: string): Promise<NotificationPreferenceRow[]> {
    return this.prisma.notification_preferences.findMany({
      where: { user_id: userId },
      select: { type: true, in_app: true, push: true },
    });
  }

  findOne(userId: string, type: string): Promise<NotificationPreferenceRow | null> {
    return this.prisma.notification_preferences.findUnique({
      where: { user_id_type: { user_id: userId, type } },
      select: { type: true, in_app: true, push: true },
    });
  }

  async upsertMany(userId: string, rows: NotificationPreferenceRow[]) {
    await this.prisma.$transaction(
      rows.map((row) =>
        this.prisma.notification_preferences.upsert({
          where: { user_id_type: { user_id: userId, type: row.type } },
          create: {
            user_id: userId,
            type: row.type,
            in_app: row.in_app,
            push: row.push,
          },
          update: { in_app: row.in_app, push: row.push, updated_at: new Date() },
        }),
      ),
    );
  }
}
