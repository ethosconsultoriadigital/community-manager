import type { Prisma, PrismaClient } from '@prisma/client';
import { scopedWhere } from '../tenant/tenant-scope';

export type CreateNotificationData = {
  agencyId: string;
  userId: string;
  clientId?: string | null;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  data?: Record<string, unknown>;
  groupKey?: string | null;
};

export type NotificationRecipientCandidate = {
  id: string;
  role: string;
  is_active: boolean;
};

const listSelect = {
  id: true,
  client_id: true,
  type: true,
  title: true,
  body: true,
  link: true,
  data: true,
  read_at: true,
  created_at: true,
} satisfies Prisma.notificationsSelect;

export class NotificationsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  create(data: CreateNotificationData) {
    return this.prisma.notifications.create({
      data: {
        agency_id: data.agencyId,
        user_id: data.userId,
        client_id: data.clientId ?? null,
        type: data.type,
        title: data.title,
        body: data.body ?? null,
        link: data.link ?? null,
        data: (data.data ?? {}) as Prisma.InputJsonValue,
        group_key: data.groupKey ?? null,
      },
      select: { id: true },
    });
  }

  /** Aviso agrupado aún sin leer (para sumar en lugar de crear otro). */
  findUnreadGroup(agencyId: string, userId: string, groupKey: string) {
    return this.prisma.notifications.findFirst({
      where: scopedWhere(agencyId, {
        user_id: userId,
        group_key: groupKey,
        read_at: null,
      }),
      orderBy: { created_at: 'desc' },
      select: { id: true, data: true },
    });
  }

  /** Actualiza un aviso agrupado y lo sube arriba (created_at = ahora). */
  updateGroup(
    id: string,
    data: {
      title: string;
      body?: string | null;
      link?: string | null;
      data: Record<string, unknown>;
    },
  ) {
    return this.prisma.notifications.update({
      where: { id },
      data: {
        title: data.title,
        body: data.body ?? null,
        ...(data.link !== undefined ? { link: data.link } : {}),
        data: data.data as Prisma.InputJsonValue,
        created_at: new Date(),
      },
      select: { id: true },
    });
  }

  async list(
    agencyId: string,
    userId: string,
    options: { skip: number; take: number; unreadOnly?: boolean },
  ) {
    const where = scopedWhere(agencyId, {
      user_id: userId,
      ...(options.unreadOnly ? { read_at: null } : {}),
    });
    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notifications.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: options.skip,
        take: options.take,
        select: listSelect,
      }),
      this.prisma.notifications.count({ where }),
      this.countUnread(agencyId, userId),
    ]);
    return { items, total, unreadCount };
  }

  countUnread(agencyId: string, userId: string) {
    return this.prisma.notifications.count({
      where: scopedWhere(agencyId, { user_id: userId, read_at: null }),
    });
  }

  async markRead(agencyId: string, userId: string, id: string): Promise<boolean> {
    const result = await this.prisma.notifications.updateMany({
      where: scopedWhere(agencyId, { id, user_id: userId, read_at: null }),
      data: { read_at: new Date() },
    });
    return result.count > 0;
  }

  async markAllRead(agencyId: string, userId: string): Promise<number> {
    const result = await this.prisma.notifications.updateMany({
      where: scopedWhere(agencyId, { user_id: userId, read_at: null }),
      data: { read_at: new Date() },
    });
    return result.count;
  }

  /** Owner/admin activos de la agencia (ven todos los clientes). */
  findAgencyWideUsers(agencyId: string): Promise<NotificationRecipientCandidate[]> {
    return this.prisma.users.findMany({
      where: { agency_id: agencyId, role: { in: ['owner', 'admin'] }, is_active: true },
      select: { id: true, role: true, is_active: true },
    });
  }

  /** Usuarios asignados a un cliente (manager/viewer), con su rol y si están activos. */
  async findClientAssignedUsers(
    agencyId: string,
    clientId: string,
  ): Promise<NotificationRecipientCandidate[]> {
    const rows = await this.prisma.user_client_assignments.findMany({
      where: scopedWhere(agencyId, { client_id: clientId }),
      select: {
        users: { select: { id: true, role: true, is_active: true, agency_id: true } },
      },
    });
    return rows
      .map((row) => row.users)
      .filter((u) => u.agency_id === agencyId)
      .map(({ id, role, is_active }) => ({ id, role, is_active }));
  }
}
