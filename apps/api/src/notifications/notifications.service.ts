import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  ClientsRepository,
  NotificationPreferencesRepository,
  NotificationsRepository,
} from '@cm/db';
import { categoryForType } from './notification-categories';
import { PushService } from './push.service';
import {
  groupedCount,
  joinEs,
  mexicoDayKey,
  platformLabel,
  resolveRecipientIds,
  snippet,
} from './notification-recipients';

export type NotificationType =
  | 'approval_requested'
  | 'post_approved'
  | 'post_rejected'
  | 'post_published'
  | 'post_failed'
  | 'account_reconnect'
  | 'generation_completed'
  | 'generation_failed';

export type NotifyAudience =
  /** owner/admin + managers asignados al cliente (sin quien hizo la acción) */
  | { kind: 'client'; excludeUserId?: string | null }
  /** solo ese usuario, si tiene acceso al cliente */
  | { kind: 'user'; userId: string };

export type NotifyInput = {
  agencyId: string;
  clientId?: string | null;
  type: NotificationType;
  link?: string | null;
  data?: Record<string, unknown>;
  audience: NotifyAudience;
  /** Si viene, se suma al aviso sin leer con la misma clave en lugar de crear otro. */
  groupKey?: string | null;
  /** Cuántos elementos aporta este aviso al grupo (por defecto 1). */
  count?: number;
  render: (ctx: { clientName: string | null; count: number }) => {
    title: string;
    body?: string | null;
  };
};

export type PublishTargetResult = {
  platform: string;
  username?: string | null;
  ok: boolean;
  error?: string | null;
};

type PostRef = {
  id: string;
  client_id: string;
  caption?: string | null;
  content_source_id?: string | null;
};

function shortError(message: string | null | undefined, max = 140): string {
  const clean = (message ?? 'Error desconocido').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function withClient(clientName: string | null, text: string): string {
  return clientName ? `${clientName}: ${text}` : text;
}

/**
 * Centro de notificaciones dentro de la app.
 * Regla de oro: nunca lanza ni bloquea. `notify()` es «disparar y olvidar»; los errores
 * (incluida la tabla aún sin migrar) solo se registran en el log.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private missingTableLogged = false;

  constructor(
    private readonly repo: NotificationsRepository,
    private readonly clients: ClientsRepository,
    @Optional() private readonly push?: PushService,
    @Optional() private readonly preferences?: NotificationPreferencesRepository,
  ) {}

  /** Preferencia «en la campanita» (sin fila o con error = activada). */
  private async inAppAllowed(userId: string, type: string): Promise<boolean> {
    if (!this.preferences) return true;
    try {
      const pref = await this.preferences.findOne(userId, categoryForType(type));
      return pref ? pref.in_app : true;
    } catch {
      return true;
    }
  }

  /** Push al dispositivo: disparar y olvidar, nunca rompe el aviso. */
  private pushTo(
    userId: string,
    input: NotifyInput,
    view: { title: string; body?: string | null },
    tag: string,
    grouped: boolean,
  ) {
    if (!this.push?.enabled) return;
    try {
      this.push.notifyUser(
        userId,
        {
          title: view.title,
          body: view.body ?? null,
          link: input.link ?? '/notificaciones',
          type: input.type,
          tag,
          renotify: !grouped,
        },
        { grouped },
      );
    } catch (error) {
      this.logFailure(error, `push ${input.type}`);
    }
  }

  /** Ejecuta la preparación de un aviso sin dejar escapar ningún error. */
  private safely(label: string, fn: () => void): void {
    try {
      fn();
    } catch (error) {
      this.logFailure(error, label);
    }
  }

  /** Disparar y olvidar: no espera ni propaga errores. */
  notify(input: NotifyInput): void {
    try {
      this.deliver(input).catch(() => undefined);
    } catch {
      /* nunca romper al que llama */
    }
  }

  /** Entrega el aviso. Devuelve cuántos usuarios lo recibieron. Nunca lanza. */
  async deliver(input: NotifyInput): Promise<number> {
    try {
      const recipients = await this.recipientsFor(input);
      if (recipients.length === 0) return 0;

      let clientName: string | null = null;
      if (input.clientId) {
        try {
          clientName =
            (await this.clients.findById(input.agencyId, input.clientId))?.name ?? null;
        } catch {
          clientName = null;
        }
      }

      const increment = Math.max(1, input.count ?? 1);
      let delivered = 0;
      for (const userId of recipients) {
        try {
          if (!(await this.inAppAllowed(userId, input.type))) {
            // No lo quiere en la campanita; el push decide con su propia preferencia.
            const view = input.render({ clientName, count: increment });
            this.pushTo(
              userId,
              input,
              view,
              `t:${input.groupKey ?? input.type}`,
              Boolean(input.groupKey),
            );
            continue;
          }
          if (input.groupKey) {
            const existing = await this.repo.findUnreadGroup(
              input.agencyId,
              userId,
              input.groupKey,
            );
            if (existing) {
              const total = groupedCount(existing.data, increment);
              const view = input.render({ clientName, count: total });
              await this.repo.updateGroup(existing.id, {
                title: view.title,
                body: view.body ?? null,
                link: input.link ?? null,
                data: { ...(input.data ?? {}), count: total },
              });
              delivered += 1;
              this.pushTo(userId, input, view, `g:${input.groupKey}`, true);
              continue;
            }
          }
          const view = input.render({ clientName, count: increment });
          const created = await this.repo.create({
            agencyId: input.agencyId,
            userId,
            clientId: input.clientId ?? null,
            type: input.type,
            title: view.title,
            body: view.body ?? null,
            link: input.link ?? null,
            data: { ...(input.data ?? {}), count: increment },
            groupKey: input.groupKey ?? null,
          });
          delivered += 1;
          this.pushTo(
            userId,
            input,
            view,
            input.groupKey ? `g:${input.groupKey}` : `n:${created?.id ?? input.type}`,
            Boolean(input.groupKey),
          );
        } catch (error) {
          this.logFailure(error, input?.type ?? 'desconocido');
        }
      }
      return delivered;
    } catch (error) {
      this.logFailure(error, input?.type ?? 'desconocido');
      return 0;
    }
  }

  private async recipientsFor(input: NotifyInput): Promise<string[]> {
    const agencyWide = await this.repo.findAgencyWideUsers(input.agencyId);
    const assigned = input.clientId
      ? await this.repo.findClientAssignedUsers(input.agencyId, input.clientId)
      : [];
    return resolveRecipientIds({
      agencyWide,
      assigned,
      onlyUserId: input.audience.kind === 'user' ? input.audience.userId : null,
      excludeUserId:
        input.audience.kind === 'client' ? input.audience.excludeUserId : null,
    });
  }

  private logFailure(error: unknown, type: string) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'P2021') {
      if (!this.missingTableLogged) {
        this.missingTableLogged = true;
        this.logger.warn(
          'Tabla notifications no existe todavía (falta aplicar schema_notifications.sql); se omiten avisos',
        );
      }
      return;
    }
    this.logger.warn(
      `Aviso ${type} no enviado: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  // ---------------------------------------------------------------------------
  // Eventos del sistema (todos disparar y olvidar)
  // ---------------------------------------------------------------------------

  /** Publicación enviada a aprobación a mano. */
  postSubmittedForApproval(
    agencyId: string,
    post: PostRef,
    actorUserId?: string | null,
  ) {
    this.safely('postSubmittedForApproval', () => {
      this.notify({
        agencyId,
        clientId: post.client_id,
        type: 'approval_requested',
        link: '/approvals',
        data: { postId: post.id },
        audience: { kind: 'client', excludeUserId: actorUserId },
        render: ({ clientName }) => ({
          title: 'Nueva publicación por aprobar',
          body: withClient(clientName, `«${snippet(post.caption)}»`),
        }),
      });
    });
  }

  /** Lote de publicaciones creadas por una fuente automática (Sheets/Radar): un solo aviso por día. */
  autoPostsPendingApproval(agencyId: string, clientId: string, count: number) {
    this.safely('autoPostsPendingApproval', () => {
      if (count <= 0) return;
      this.notify({
        agencyId,
        clientId,
        type: 'approval_requested',
        link: '/approvals',
        data: { automatic: true },
        audience: { kind: 'client' },
        groupKey: `auto-pending:${clientId}:${mexicoDayKey()}`,
        count,
        render: ({ clientName, count: total }) => ({
          title:
            total === 1
              ? '1 publicación nueva por aprobar'
              : `${total} publicaciones nuevas por aprobar`,
          body: withClient(clientName, 'llegaron hoy desde la fuente automática'),
        }),
      });
    });
  }

  postApproved(agencyId: string, post: PostRef, actorUserId?: string | null) {
    this.safely('postApproved', () => {
      const automatic = Boolean(post.content_source_id);
      this.notify({
        agencyId,
        clientId: post.client_id,
        type: 'post_approved',
        link: '/approvals',
        data: { postId: post.id, automatic },
        audience: { kind: 'client', excludeUserId: actorUserId },
        groupKey: automatic
          ? `auto-approved:${post.client_id}:${mexicoDayKey()}`
          : null,
        render: ({ clientName, count }) =>
          automatic && count > 1
            ? {
                title: `${count} publicaciones aprobadas hoy`,
                body: withClient(
                  clientName,
                  'de la fuente automática; ya se pueden programar',
                ),
              }
            : {
                title: 'Publicación aprobada',
                body: withClient(
                  clientName,
                  `«${snippet(post.caption)}» ya se puede programar`,
                ),
              },
      });
    });
  }

  postRejected(
    agencyId: string,
    post: PostRef,
    actorUserId?: string | null,
    comment?: string | null,
  ) {
    this.safely('postRejected', () => {
      const automatic = Boolean(post.content_source_id);
      const reason = comment?.trim() ? ` · Motivo: ${snippet(comment, 100)}` : '';
      this.notify({
        agencyId,
        clientId: post.client_id,
        type: 'post_rejected',
        link: '/composer',
        data: { postId: post.id, automatic },
        audience: { kind: 'client', excludeUserId: actorUserId },
        groupKey: automatic
          ? `auto-rejected:${post.client_id}:${mexicoDayKey()}`
          : null,
        render: ({ clientName, count }) =>
          automatic && count > 1
            ? {
                title: `${count} publicaciones rechazadas hoy`,
                body: withClient(
                  clientName,
                  'de la fuente automática; regresaron a borrador',
                ),
              }
            : {
                title: 'Publicación rechazada',
                body: withClient(
                  clientName,
                  `«${snippet(post.caption)}» regresó a borrador${reason}`,
                ),
              },
      });
    });
  }

  /** Resultado de publicar un post en sus redes. Las automáticas se agrupan por día. */
  postPublishResult(agencyId: string, post: PostRef, results: PublishTargetResult[]) {
    this.safely('postPublishResult', () => {
      if (results.length === 0) return;
      const ok = results.filter((r) => r.ok);
      const failed = results.filter((r) => !r.ok);
      const automatic = Boolean(post.content_source_id);
      const day = mexicoDayKey();
      const failText = failed
        .map((r) => `${platformLabel(r.platform)}: ${shortError(r.error)}`)
        .join(' · ');

      if (ok.length > 0 && failed.length === 0) {
        const nets = joinEs([...new Set(ok.map((r) => platformLabel(r.platform)))]);
        this.notify({
          agencyId,
          clientId: post.client_id,
          type: 'post_published',
          link: '/calendar',
          data: { postId: post.id, platforms: ok.map((r) => r.platform), automatic },
          audience: { kind: 'client' },
          groupKey: automatic ? `auto-published:${post.client_id}:${day}` : null,
          render: ({ clientName, count }) =>
            automatic && count > 1
              ? {
                  title: `${count} publicaciones automáticas publicadas hoy`,
                  body: withClient(clientName, `la última en ${nets}`),
                }
              : {
                  title: `Publicada en ${nets}`,
                  body: withClient(clientName, `«${snippet(post.caption)}»`),
                },
        });
        return;
      }

      const failedNets = joinEs([
        ...new Set(failed.map((r) => platformLabel(r.platform))),
      ]);
      const okNote = ok.length
        ? ` (sí salió en ${joinEs([...new Set(ok.map((r) => platformLabel(r.platform)))])})`
        : '';
      this.notify({
        agencyId,
        clientId: post.client_id,
        type: 'post_failed',
        link: '/calendar',
        data: {
          postId: post.id,
          failed: failed.map((r) => ({
            platform: r.platform,
            error: shortError(r.error, 300),
          })),
          automatic,
        },
        audience: { kind: 'client' },
        groupKey: automatic ? `auto-failed:${post.client_id}:${day}` : null,
        render: ({ clientName, count }) =>
          automatic && count > 1
            ? {
                title: `${count} publicaciones automáticas fallaron hoy`,
                body: withClient(clientName, `último error: ${failText}`),
              }
            : {
                title: `Falló la publicación en ${failedNets}`,
                body: withClient(
                  clientName,
                  `«${snippet(post.caption, 50)}»${okNote} · ${failText}`,
                ),
              },
      });
    });
  }

  /** Una cuenta quedó en «Requiere reconexión». Un solo aviso sin leer por cuenta. */
  accountNeedsReconnection(
    agencyId: string,
    account: {
      id: string;
      client_id: string;
      platform: string;
      username?: string | null;
    },
  ) {
    this.safely('accountNeedsReconnection', () => {
      const name = account.username?.trim()
        ? ` ${account.username.startsWith('@') ? account.username : `@${account.username}`}`
        : '';
      const label = `${platformLabel(account.platform)}${name}`;
      this.notify({
        agencyId,
        clientId: account.client_id,
        type: 'account_reconnect',
        link: '/cuentas',
        data: { socialAccountId: account.id, platform: account.platform },
        audience: { kind: 'client' },
        groupKey: `reconnect:${account.id}`,
        render: ({ clientName }) => ({
          title: `Cuenta por reconectar: ${label}`,
          body: withClient(
            clientName,
            'la red quitó el acceso. Reconéctala en Cuentas para seguir publicando.',
          ),
        }),
      });
    });
  }

  /** Generación de imagen, Reel o avatar terminada o fallida (solo a quien la pidió). */
  generationFinished(
    agencyId: string,
    input: {
      kind: 'image' | 'reel' | 'avatar';
      ok: boolean;
      clientId?: string | null;
      userId?: string | null;
      postId?: string | null;
      postStatus?: string | null;
      error?: string | null;
    },
  ) {
    this.safely('generationFinished', () => {
      if (!input.userId) return;
      const what =
        input.kind === 'image'
          ? 'La imagen'
          : input.kind === 'reel'
            ? 'El Reel'
            : 'El video con avatar';
      const ready =
        input.kind === 'image'
          ? 'Imagen lista'
          : input.kind === 'reel'
            ? 'Reel listo'
            : 'Video con avatar listo';
      const pending = input.postStatus === 'pending_approval';
      this.notify({
        agencyId,
        clientId: input.clientId ?? null,
        type: input.ok ? 'generation_completed' : 'generation_failed',
        link: input.ok && pending ? '/approvals' : '/composer',
        data: { kind: input.kind, postId: input.postId ?? null },
        audience: { kind: 'user', userId: input.userId },
        render: ({ clientName }) =>
          input.ok
            ? {
                title: ready,
                body: withClient(
                  clientName,
                  pending
                    ? 'la publicación quedó en Aprobaciones'
                    : 'la publicación quedó en borrador',
                ),
              }
            : {
                title: `No se pudo generar ${what.charAt(0).toLowerCase()}${what.slice(1)}`,
                body: withClient(clientName, shortError(input.error)),
              },
      });
    });
  }
}
