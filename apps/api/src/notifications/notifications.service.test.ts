import { describe, expect, it, vi } from 'vitest';
import { groupedCount, resolveRecipientIds } from './notification-recipients';
import { NotificationsService } from './notifications.service';
import { PublishPostService } from '../jobs/publish-post.service';

const owner = { id: 'owner', role: 'owner', is_active: true };
const admin = { id: 'admin', role: 'admin', is_active: true };
const inactiveAdmin = { id: 'admin-off', role: 'admin', is_active: false };
const managerA = { id: 'mgr-a', role: 'manager', is_active: true };
const viewerA = { id: 'viewer-a', role: 'viewer', is_active: true };
const managerOff = { id: 'mgr-off', role: 'manager', is_active: false };

function createService(overrides: Record<string, unknown> = {}) {
  const repo = {
    findAgencyWideUsers: vi.fn().mockResolvedValue([owner, admin, inactiveAdmin]),
    findClientAssignedUsers: vi.fn().mockResolvedValue([managerA, viewerA, managerOff]),
    findUnreadGroup: vi.fn().mockResolvedValue(null),
    updateGroup: vi.fn().mockResolvedValue({ id: 'n1' }),
    create: vi.fn().mockResolvedValue({ id: 'n1' }),
    ...overrides,
  };
  const clients = {
    findById: vi.fn().mockResolvedValue({ id: 'c1', name: 'Cliente Demo' }),
  };
  const service = new NotificationsService(repo as never, clients as never);
  return { service, repo, clients };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('resolveRecipientIds', () => {
  it('owner/admin activos + managers asignados; sin viewers ni inactivos', () => {
    const ids = resolveRecipientIds({
      agencyWide: [owner, admin, inactiveAdmin],
      assigned: [managerA, viewerA, managerOff],
    });
    expect(ids.sort()).toEqual(['admin', 'mgr-a', 'owner']);
  });

  it('no avisa a quien hizo la acción', () => {
    const ids = resolveRecipientIds({
      agencyWide: [owner, admin],
      assigned: [managerA],
      excludeUserId: 'mgr-a',
    });
    expect(ids).not.toContain('mgr-a');
    expect(ids).toHaveLength(2);
  });

  it('un manager de otro cliente no recibe nada (aislamiento)', () => {
    // mgr-b no está asignado a este cliente: no aparece aunque se pida solo a él
    expect(
      resolveRecipientIds({
        agencyWide: [owner],
        assigned: [managerA],
        onlyUserId: 'mgr-b',
      }),
    ).toEqual([]);
    expect(
      resolveRecipientIds({
        agencyWide: [owner],
        assigned: [managerA],
        onlyUserId: 'mgr-a',
      }),
    ).toEqual(['mgr-a']);
  });

  it('sin cliente: solo owner/admin', () => {
    expect(
      resolveRecipientIds({ agencyWide: [owner, admin], assigned: [] }).sort(),
    ).toEqual(['admin', 'owner']);
  });
});

describe('NotificationsService', () => {
  it('crea un aviso por destinatario con el nombre del cliente', async () => {
    const { service, repo } = createService();
    const delivered = await service.deliver({
      agencyId: 'a1',
      clientId: 'c1',
      type: 'post_approved',
      link: '/approvals',
      audience: { kind: 'client', excludeUserId: 'owner' },
      render: ({ clientName }) => ({
        title: 'Publicación aprobada',
        body: `${clientName}: hola`,
      }),
    });
    expect(delivered).toBe(2);
    expect(repo.create).toHaveBeenCalledTimes(2);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        agencyId: 'a1',
        clientId: 'c1',
        type: 'post_approved',
        title: 'Publicación aprobada',
        body: 'Cliente Demo: hola',
        link: '/approvals',
      }),
    );
    const userIds = repo.create.mock.calls
      .map((c) => (c[0] as { userId: string }).userId)
      .sort();
    expect(userIds).toEqual(['admin', 'mgr-a']);
  });

  it('agrupa lotes automáticos: suma al aviso sin leer en lugar de crear otro', async () => {
    const { service, repo } = createService({
      findAgencyWideUsers: vi.fn().mockResolvedValue([owner]),
      findClientAssignedUsers: vi.fn().mockResolvedValue([]),
      findUnreadGroup: vi
        .fn()
        .mockResolvedValue({ id: 'existing', data: { count: 7 } }),
    });
    await service.deliver({
      agencyId: 'a1',
      clientId: 'c1',
      type: 'approval_requested',
      audience: { kind: 'client' },
      groupKey: 'auto-pending:c1:2026-12-08',
      count: 5,
      render: ({ count }) => ({ title: `${count} publicaciones nuevas por aprobar` }),
    });
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.updateGroup).toHaveBeenCalledWith(
      'existing',
      expect.objectContaining({
        title: '12 publicaciones nuevas por aprobar',
        data: expect.objectContaining({ count: 12 }),
      }),
    );
  });

  it('primer aviso del grupo: se crea con el tamaño del lote', async () => {
    const { service, repo } = createService({
      findAgencyWideUsers: vi.fn().mockResolvedValue([owner]),
      findClientAssignedUsers: vi.fn().mockResolvedValue([]),
    });
    service.autoPostsPendingApproval('a1', 'c1', 9);
    await flush();
    await flush();
    expect(repo.create).toHaveBeenCalledTimes(1);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: '9 publicaciones nuevas por aprobar',
        groupKey: expect.stringMatching(/^auto-pending:c1:\d{4}-\d{2}-\d{2}$/),
        data: expect.objectContaining({ count: 9 }),
      }),
    );
  });

  it('groupedCount suma sobre el conteo anterior', () => {
    expect(groupedCount({ count: 3 }, 2)).toBe(5);
    expect(groupedCount(null, 1)).toBe(2);
  });

  it('si la base falla (o la tabla no existe), deliver no lanza', async () => {
    const missing = Object.assign(new Error('table does not exist'), { code: 'P2021' });
    const { service } = createService({
      findAgencyWideUsers: vi.fn().mockRejectedValue(missing),
    });
    await expect(
      service.deliver({
        agencyId: 'a1',
        type: 'post_published',
        audience: { kind: 'client' },
        render: () => ({ title: 'x' }),
      }),
    ).resolves.toBe(0);

    const { service: s2 } = createService({
      create: vi.fn().mockRejectedValue(new Error('boom')),
    });
    await expect(
      s2.deliver({
        agencyId: 'a1',
        clientId: 'c1',
        type: 'post_published',
        audience: { kind: 'client' },
        render: () => ({ title: 'x' }),
      }),
    ).resolves.toBe(0);
  });

  it('los eventos nunca lanzan, aunque el render falle', () => {
    const { service } = createService();
    expect(() =>
      service.postPublishResult('a1', null as never, [
        { platform: 'facebook', ok: true },
      ]),
    ).not.toThrow();
    expect(() => service.notify(null as never)).not.toThrow();
  });

  it('publicación fallida: un aviso con la red y el error resumido', async () => {
    const { service, repo } = createService({
      findAgencyWideUsers: vi.fn().mockResolvedValue([owner]),
      findClientAssignedUsers: vi.fn().mockResolvedValue([]),
    });
    service.postPublishResult(
      'a1',
      { id: 'p1', client_id: 'c1', caption: 'Hola mundo' },
      [
        { platform: 'instagram', ok: false, error: 'Token caducado' },
        { platform: 'facebook', ok: true },
      ],
    );
    await flush();
    await flush();
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'post_failed',
        title: 'Falló la publicación en Instagram',
        link: '/calendar',
        groupKey: null,
      }),
    );
    const body = (repo.create.mock.calls[0][0] as { body: string }).body;
    expect(body).toContain('Instagram: Token caducado');
    expect(body).toContain('sí salió en Facebook');
  });
});

describe('PublishPostService + avisos', () => {
  it('un fallo en avisos no rompe la publicación', async () => {
    const notifications = new NotificationsService(
      {
        findAgencyWideUsers: vi.fn().mockRejectedValue(new Error('db caída')),
      } as never,
      { findById: vi.fn() } as never,
    );
    const posts = {
      findForPublish: vi.fn().mockResolvedValue({
        id: 'post-1',
        client_id: 'c1',
        status: 'scheduled',
        caption: 'Hola',
        hashtags: [],
        approvals: [{ id: 'ap1', status: 'approved' }],
        media_assets: [],
        post_targets: [{ id: 't1', status: 'pending', social_account_id: 'sa1' }],
      }),
      markPublishing: vi.fn(),
      updateTargetStatus: vi.fn(),
      refreshAggregateStatus: vi.fn(),
    };
    const publisher = {
      publish: vi.fn().mockRejectedValue(new Error('Instagram caído')),
    };
    const service = new PublishPostService(
      { get: vi.fn().mockReturnValue('x') } as never,
      posts as never,
      {} as never,
      {
        findByIdWithToken: vi.fn().mockResolvedValue(null),
        updateConnectionStatus: vi.fn(),
      } as never,
      { getPublisher: vi.fn().mockReturnValue(publisher) } as never,
      { notifyFromPost: vi.fn(), isAabPost: vi.fn().mockResolvedValue(false) } as never,
      notifications,
    );
    const spy = vi.spyOn(notifications, 'postPublishResult');

    await expect(
      service.publishPost({ agencyId: 'a1', postId: 'post-1' }),
    ).resolves.toBeUndefined();
    await flush();
    expect(posts.updateTargetStatus).toHaveBeenCalledWith(
      'a1',
      'post-1',
      't1',
      expect.objectContaining({ status: 'failed' }),
    );
    expect(posts.refreshAggregateStatus).toHaveBeenCalled();
    expect(spy).toHaveBeenCalledWith('a1', expect.objectContaining({ id: 'post-1' }), [
      expect.objectContaining({ ok: false }),
    ]);
  });
});
