'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { NotificationRow } from '@/components/NotificationBell';
import { PageHeader } from '@/components/PageTypography';
import { Pagination } from '@/components/Pagination';
import { PushSettings } from '@/components/PushSettings';
import { apiFetch } from '@/lib/api';
import {
  useNotifications,
  type AppNotification,
  type NotificationsPage,
} from '@/lib/notifications';

const PAGE_SIZE = 20;

export default function NotificacionesPage() {
  const router = useRouter();
  const { markRead, markAllRead, refreshCount } = useNotifications();
  const [data, setData] = useState<NotificationsPage | null>(null);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<NotificationsPage>(
        `/notifications?page=${page}&pageSize=${PAGE_SIZE}${unreadOnly ? '&unreadOnly=1' : ''}`,
      );
      setData(res);
      setError(null);
    } catch {
      setError('No se pudieron cargar las notificaciones');
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openItem(item: AppNotification) {
    if (!item.read_at) await markRead(item.id);
    if (item.link) router.push(item.link);
    else void load();
  }

  async function readAll() {
    await markAllRead();
    await load();
    void refreshCount();
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-6">
      <PageHeader
        helpSection="notificaciones"
        title="Notificaciones"
        description="Historial de avisos del sistema: publicaciones por aprobar, aprobadas o rechazadas, publicadas o con error, cuentas por reconectar y contenido generado. Solo ves los de tus clientes."
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => {
              setUnreadOnly(e.target.checked);
              setPage(1);
            }}
          />
          Solo sin leer
        </label>
        <span className="text-xs text-muted">
          {data ? `${data.unreadCount} sin leer` : ''}
        </span>
        <button
          type="button"
          disabled={!data || data.unreadCount === 0}
          onClick={() => void readAll()}
          className="ml-auto rounded-md border border-line-strong px-3 py-1.5 text-xs text-ink hover:bg-canvas disabled:opacity-50"
        >
          Marcar todo como leído
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="rounded-xl border border-line bg-surface p-1.5">
        {!data ? (
          <p className="px-3 py-8 text-center text-sm text-muted">Cargando…</p>
        ) : data.items.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted">
            {unreadOnly
              ? 'No tienes avisos sin leer.'
              : 'Todavía no hay notificaciones.'}
          </p>
        ) : (
          data.items.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              onOpen={(n) => void openItem(n)}
            />
          ))
        )}
      </div>

      {data && data.total > PAGE_SIZE ? (
        <Pagination
          page={page}
          totalPages={totalPages}
          totalItems={data.total}
          onPageChange={setPage}
          label="avisos"
        />
      ) : null}

      <PushSettings />
    </div>
  );
}
