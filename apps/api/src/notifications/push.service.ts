import { createHash } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  NotificationPreferencesRepository,
  PushSubscriptionsRepository,
  type PushSubscriptionRecord,
} from '@cm/db';
import webpush from 'web-push';
import { categoryForType } from './notification-categories';

export type PushPayload = {
  title: string;
  body?: string | null;
  link?: string | null;
  type: string;
  /** Mismo tag = el aviso reemplaza al anterior en el dispositivo (avisos agrupados). */
  tag: string;
  /** false = reemplazo silencioso (sin volver a sonar). */
  renotify?: boolean;
};

export type PushSendResult = { sent: number; removed: number; failed: number };

type Sender = (
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  payload: string,
  options: webpush.RequestOptions,
) => Promise<unknown>;

const EMPTY: PushSendResult = { sent: 0, removed: 0, failed: 0 };
/** Para avisos agrupados: como máximo un push cada 10 min por grupo y usuario. */
const GROUP_THROTTLE_MS = 10 * 60_000;

/** Topic de Web Push (máx. 32 caracteres URL-safe): reemplaza envíos pendientes del mismo grupo. */
export function pushTopic(tag: string): string {
  return createHash('sha256').update(tag).digest('base64url').slice(0, 32);
}

/**
 * Envío de notificaciones push (Web Push / VAPID).
 * Si faltan VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT queda desactivado sin errores.
 * Nunca lanza: los fallos solo van al log.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly publicKey: string | null = null;
  private readonly vapid: (webpush.VapidKeys & { subject: string }) | null = null;
  private missingTableLogged = false;
  private readonly lastGroupPush = new Map<string, number>();
  /** Reemplazable en tests. */
  sender: Sender = (subscription, payload, options) =>
    webpush.sendNotification(subscription, payload, options);

  constructor(
    private readonly subscriptions: PushSubscriptionsRepository,
    private readonly preferences: NotificationPreferencesRepository,
    @Optional() config?: ConfigService,
  ) {
    const read = (key: string) =>
      (config?.get<string>(key) ?? process.env[key] ?? '').trim();
    const publicKey = read('VAPID_PUBLIC_KEY');
    const privateKey = read('VAPID_PRIVATE_KEY');
    const subject = read('VAPID_SUBJECT');
    if (!publicKey || !privateKey || !subject) {
      this.logger.log(
        'Push desactivado: faltan las claves VAPID (la campanita sigue igual)',
      );
      return;
    }
    try {
      // Valida el formato de las claves y del subject (lanza si son inválidas).
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.publicKey = publicKey;
      this.vapid = { publicKey, privateKey, subject };
    } catch (error) {
      this.logger.warn(
        `Push desactivado: claves VAPID inválidas (${error instanceof Error ? error.message : error})`,
      );
    }
  }

  get enabled(): boolean {
    return this.vapid !== null;
  }

  getPublicKey(): string | null {
    return this.publicKey;
  }

  /** Disparar y olvidar. */
  notifyUser(
    userId: string,
    payload: PushPayload,
    opts: { grouped?: boolean } = {},
  ): void {
    if (!this.enabled) return;
    try {
      this.sendToUser(userId, payload, opts).catch(() => undefined);
    } catch {
      /* nunca romper al que llama */
    }
  }

  /**
   * Envía el push a todos los dispositivos del usuario, respetando sus preferencias.
   * `force` (push de prueba) ignora preferencias y el límite de agrupados. Nunca lanza.
   */
  async sendToUser(
    userId: string,
    payload: PushPayload,
    opts: { grouped?: boolean; force?: boolean } = {},
  ): Promise<PushSendResult> {
    const vapid = this.vapid;
    if (!vapid) return EMPTY;
    try {
      if (!opts.force) {
        if (!(await this.pushAllowed(userId, payload.type))) return EMPTY;
        if (opts.grouped && this.throttled(`${userId}:${payload.tag}`)) return EMPTY;
      }
      const subs = await this.subscriptions.listForUser(userId);
      if (subs.length === 0) return EMPTY;
      const body = JSON.stringify({
        title: payload.title,
        body: payload.body ?? '',
        link: payload.link ?? '/notificaciones',
        tag: payload.tag,
        renotify: payload.renotify ?? true,
        type: payload.type,
      });
      const results = await Promise.all(
        subs.map((sub) => this.sendOne(sub, body, payload.tag, vapid)),
      );
      return results.reduce<PushSendResult>((acc, r) => ({ ...acc, [r]: acc[r] + 1 }), {
        sent: 0,
        removed: 0,
        failed: 0,
      });
    } catch (error) {
      this.logFailure(error);
      return EMPTY;
    }
  }

  private async pushAllowed(userId: string, type: string): Promise<boolean> {
    try {
      const pref = await this.preferences.findOne(userId, categoryForType(type));
      return pref ? pref.push : true;
    } catch (error) {
      this.logFailure(error);
      return true;
    }
  }

  private throttled(key: string): boolean {
    const now = Date.now();
    const last = this.lastGroupPush.get(key);
    if (last && now - last < GROUP_THROTTLE_MS) return true;
    this.lastGroupPush.set(key, now);
    if (this.lastGroupPush.size > 5000) {
      for (const [k, t] of this.lastGroupPush) {
        if (now - t > GROUP_THROTTLE_MS) this.lastGroupPush.delete(k);
      }
    }
    return false;
  }

  private async sendOne(
    sub: PushSubscriptionRecord,
    body: string,
    tag: string,
    vapid: webpush.VapidKeys & { subject: string },
  ): Promise<keyof PushSendResult> {
    try {
      await this.sender(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        body,
        {
          TTL: 24 * 60 * 60,
          timeout: 10_000,
          topic: pushTopic(tag),
          urgency: 'normal',
          vapidDetails: vapid,
        },
      );
      this.subscriptions.touch(sub.id).catch(() => undefined);
      return 'sent';
    } catch (error) {
      const status = (error as { statusCode?: number } | null)?.statusCode;
      if (status === 404 || status === 410) {
        // El navegador ya no acepta esta suscripción (se desinstaló o se quitó el permiso).
        await this.subscriptions.removeById(sub.id).catch(() => undefined);
        return 'removed';
      }
      this.logger.warn(
        `Push no enviado (${status ?? 'sin código'}): ${error instanceof Error ? error.message : String(error)}`,
      );
      return 'failed';
    }
  }

  private logFailure(error: unknown) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'P2021') {
      if (!this.missingTableLogged) {
        this.missingTableLogged = true;
        this.logger.warn(
          'Tablas de push no existen todavía (falta aplicar schema_push.sql); se omite el push',
        );
      }
      return;
    }
    this.logger.warn(`Push: ${error instanceof Error ? error.message : String(error)}`);
  }
}
