import { describe, expect, it, vi } from 'vitest';
import webpush from 'web-push';
import { NotificationsService } from './notifications.service';
import { categoryForType } from './notification-categories';
import { PushService, pushTopic } from './push.service';

const keys = webpush.generateVAPIDKeys();
const goodConfig = {
  get: (k: string) =>
    ({
      VAPID_PUBLIC_KEY: keys.publicKey,
      VAPID_PRIVATE_KEY: keys.privateKey,
      VAPID_SUBJECT: 'mailto:avisos@ejemplo.com',
    })[k],
};
const emptyConfig = { get: () => '' };

const sub = {
  id: 's1',
  endpoint: 'https://push.example.com/abc',
  p256dh: 'p',
  auth: 'a',
};
const payload = {
  title: 'Hola',
  body: 'Cuerpo',
  link: '/approvals',
  type: 'post_approved',
  tag: 'n:1',
};

function makePush(opts: { config?: unknown; pref?: unknown; subs?: unknown[] } = {}) {
  const subscriptions = {
    listForUser: vi.fn().mockResolvedValue(opts.subs ?? [sub]),
    removeById: vi.fn().mockResolvedValue(1),
    touch: vi.fn().mockResolvedValue(undefined),
  };
  const preferences = { findOne: vi.fn().mockResolvedValue(opts.pref ?? null) };
  const push = new PushService(
    subscriptions as never,
    preferences as never,
    (opts.config ?? goodConfig) as never,
  );
  const sender = vi.fn().mockResolvedValue({ statusCode: 201 });
  push.sender = sender;
  return { push, subscriptions, preferences, sender };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('PushService', () => {
  it('sin claves VAPID queda desactivado y no envía ni lanza', async () => {
    const savedEnv = { ...process.env };
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_SUBJECT;
    const { push, sender, subscriptions } = makePush({ config: emptyConfig });
    expect(push.enabled).toBe(false);
    expect(push.getPublicKey()).toBeNull();
    await expect(push.sendToUser('u1', payload)).resolves.toEqual({
      sent: 0,
      removed: 0,
      failed: 0,
    });
    expect(() => push.notifyUser('u1', payload)).not.toThrow();
    expect(sender).not.toHaveBeenCalled();
    expect(subscriptions.listForUser).not.toHaveBeenCalled();
    process.env = savedEnv;
  });

  it('claves inválidas: desactivado sin lanzar', () => {
    const { push } = makePush({
      config: {
        get: (k: string) =>
          ({
            VAPID_PUBLIC_KEY: 'x',
            VAPID_PRIVATE_KEY: 'y',
            VAPID_SUBJECT: 'mailto:a@b.c',
          })[k],
      },
    });
    expect(push.enabled).toBe(false);
  });

  it('envía a las suscripciones del usuario con topic del tag', async () => {
    const { push, sender, subscriptions } = makePush();
    expect(push.enabled).toBe(true);
    const r = await push.sendToUser('u1', payload);
    expect(r).toEqual({ sent: 1, removed: 0, failed: 0 });
    const [target, body, options] = sender.mock.calls[0];
    expect(target).toEqual({
      endpoint: sub.endpoint,
      keys: { p256dh: 'p', auth: 'a' },
    });
    expect(JSON.parse(body)).toMatchObject({
      title: 'Hola',
      link: '/approvals',
      tag: 'n:1',
    });
    expect(options.topic).toBe(pushTopic('n:1'));
    expect(options.topic).toMatch(/^[A-Za-z0-9_-]{1,32}$/);
    expect(subscriptions.touch).toHaveBeenCalledWith('s1');
  });

  it('410 o 404 borra la suscripción', async () => {
    const { push, sender, subscriptions } = makePush({
      subs: [sub, { ...sub, id: 's2', endpoint: 'https://push.example.com/def' }],
    });
    sender
      .mockRejectedValueOnce(Object.assign(new Error('Gone'), { statusCode: 410 }))
      .mockRejectedValueOnce(
        Object.assign(new Error('Not found'), { statusCode: 404 }),
      );
    const r = await push.sendToUser('u1', payload);
    expect(r).toEqual({ sent: 0, removed: 2, failed: 0 });
    expect(subscriptions.removeById).toHaveBeenCalledWith('s1');
    expect(subscriptions.removeById).toHaveBeenCalledWith('s2');
  });

  it('otros errores no borran la suscripción', async () => {
    const { push, sender, subscriptions } = makePush();
    sender.mockRejectedValueOnce(Object.assign(new Error('boom'), { statusCode: 500 }));
    await expect(push.sendToUser('u1', payload)).resolves.toEqual({
      sent: 0,
      removed: 0,
      failed: 1,
    });
    expect(subscriptions.removeById).not.toHaveBeenCalled();
  });

  it('respeta la preferencia push desactivada de la categoría', async () => {
    const { push, sender, preferences } = makePush({
      pref: { type: 'approvals', in_app: true, push: false },
    });
    await expect(push.sendToUser('u1', payload)).resolves.toEqual({
      sent: 0,
      removed: 0,
      failed: 0,
    });
    expect(preferences.findOne).toHaveBeenCalledWith('u1', 'approvals');
    expect(sender).not.toHaveBeenCalled();
  });

  it('el push de prueba (force) ignora preferencias', async () => {
    const { push, sender } = makePush({
      pref: { type: 'generation', in_app: true, push: false },
    });
    const r = await push.sendToUser(
      'u1',
      { ...payload, type: 'test' },
      { force: true },
    );
    expect(r.sent).toBe(1);
    expect(sender).toHaveBeenCalledTimes(1);
  });

  it('avisos agrupados: no repite push del mismo grupo en 10 minutos', async () => {
    const { push, sender } = makePush();
    await push.sendToUser('u1', { ...payload, tag: 'g:auto' }, { grouped: true });
    await push.sendToUser('u1', { ...payload, tag: 'g:auto' }, { grouped: true });
    expect(sender).toHaveBeenCalledTimes(1);
  });

  it('si fallan las tablas (P2021) no lanza', async () => {
    const { push, subscriptions } = makePush();
    subscriptions.listForUser.mockRejectedValueOnce(
      Object.assign(new Error('missing'), { code: 'P2021' }),
    );
    await expect(push.sendToUser('u1', payload)).resolves.toEqual({
      sent: 0,
      removed: 0,
      failed: 0,
    });
  });

  it('categorías por tipo', () => {
    expect(categoryForType('approval_requested')).toBe('approvals');
    expect(categoryForType('post_rejected')).toBe('approvals');
    expect(categoryForType('post_published')).toBe('publications');
    expect(categoryForType('post_failed')).toBe('failures');
    expect(categoryForType('account_reconnect')).toBe('reconnect');
    expect(categoryForType('generation_failed')).toBe('generation');
  });
});

describe('NotificationsService + push', () => {
  function makeNotifications(push: unknown, prefs?: unknown) {
    const repo = {
      findAgencyWideUsers: vi
        .fn()
        .mockResolvedValue([{ id: 'owner', role: 'owner', is_active: true }]),
      findClientAssignedUsers: vi.fn().mockResolvedValue([]),
      findUnreadGroup: vi.fn().mockResolvedValue(null),
      updateGroup: vi.fn().mockResolvedValue({ id: 'n1' }),
      create: vi.fn().mockResolvedValue({ id: 'n1' }),
    };
    const clients = {
      findById: vi.fn().mockResolvedValue({ id: 'c1', name: 'Cliente Demo' }),
    };
    const service = new NotificationsService(
      repo as never,
      clients as never,
      push as never,
      prefs as never,
    );
    return { service, repo };
  }
  const input = {
    agencyId: 'a1',
    clientId: 'c1',
    type: 'post_approved' as const,
    link: '/approvals',
    audience: { kind: 'client' as const },
    render: () => ({ title: 'Publicación aprobada', body: 'x' }),
  };

  it('un fallo del push no rompe el aviso en la campanita', async () => {
    const push = {
      enabled: true,
      notifyUser: vi.fn(() => {
        throw new Error('push roto');
      }),
    };
    const { service, repo } = makeNotifications(push);
    await expect(service.deliver(input)).resolves.toBe(1);
    expect(repo.create).toHaveBeenCalledTimes(1);
    expect(push.notifyUser).toHaveBeenCalledTimes(1);
  });

  it('manda push con tag del aviso creado', async () => {
    const push = { enabled: true, notifyUser: vi.fn() };
    const { service } = makeNotifications(push);
    await service.deliver(input);
    expect(push.notifyUser).toHaveBeenCalledWith(
      'owner',
      expect.objectContaining({
        title: 'Publicación aprobada',
        link: '/approvals',
        tag: 'n:n1',
        renotify: true,
      }),
      { grouped: false },
    );
  });

  it('avisos agrupados usan el tag del grupo y reemplazo silencioso', async () => {
    const push = { enabled: true, notifyUser: vi.fn() };
    const { service } = makeNotifications(push);
    await service.deliver({ ...input, groupKey: 'auto-approved:c1:2026-12-08' });
    expect(push.notifyUser).toHaveBeenCalledWith(
      'owner',
      expect.objectContaining({
        tag: 'g:auto-approved:c1:2026-12-08',
        renotify: false,
      }),
      { grouped: true },
    );
  });

  it('preferencia «en la campanita» desactivada: no se guarda el aviso', async () => {
    const push = { enabled: true, notifyUser: vi.fn() };
    const prefs = {
      findOne: vi
        .fn()
        .mockResolvedValue({ type: 'approvals', in_app: false, push: true }),
    };
    const { service, repo } = makeNotifications(push, prefs);
    await expect(service.deliver(input)).resolves.toBe(0);
    expect(repo.create).not.toHaveBeenCalled();
    expect(push.notifyUser).toHaveBeenCalledTimes(1);
  });

  it('push desactivado (sin claves): notify sigue funcionando', async () => {
    const push = { enabled: false, notifyUser: vi.fn() };
    const { service, repo } = makeNotifications(push);
    service.notify(input);
    await flush();
    await flush();
    expect(repo.create).toHaveBeenCalledTimes(1);
    expect(push.notifyUser).not.toHaveBeenCalled();
  });
});
