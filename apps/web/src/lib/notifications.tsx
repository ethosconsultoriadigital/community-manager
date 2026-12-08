'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { resyncPushSilently } from '@/lib/push';

export type AppNotification = {
  id: string;
  client_id: string | null;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
};

export type NotificationsPage = {
  items: AppNotification[];
  total: number;
  unreadCount: number;
  page: number;
  pageSize: number;
};

/** Cada cuánto se consulta el contador (solo con la pestaña visible). */
const POLL_MS = 45_000;

type NotificationsContextValue = {
  unreadCount: number;
  recent: AppNotification[];
  loadingRecent: boolean;
  refreshCount: () => Promise<void>;
  loadRecent: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [recent, setRecent] = useState<AppNotification[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(false);
  const mounted = useRef(true);
  const router = useRouter();

  const refreshCount = useCallback(async () => {
    try {
      const res = await apiFetch<{ unreadCount: number }>(
        '/notifications/unread-count',
      );
      if (mounted.current) setUnreadCount(res.unreadCount ?? 0);
    } catch {
      /* sin red o API ocupada: se reintenta en el siguiente ciclo */
    }
  }, []);

  const loadRecent = useCallback(async () => {
    setLoadingRecent(true);
    try {
      const res = await apiFetch<NotificationsPage>('/notifications?page=1&pageSize=8');
      if (!mounted.current) return;
      setRecent(res.items ?? []);
      setUnreadCount(res.unreadCount ?? 0);
    } catch {
      /* se muestra la lista anterior */
    } finally {
      if (mounted.current) setLoadingRecent(false);
    }
  }, []);

  const markRead = useCallback(async (id: string) => {
    setRecent((items) =>
      items.map((n) =>
        n.id === id && !n.read_at ? { ...n, read_at: new Date().toISOString() } : n,
      ),
    );
    try {
      const res = await apiFetch<{ updated: boolean }>(`/notifications/${id}/read`, {
        method: 'POST',
      });
      if (res.updated) setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      /* no pasa nada: se corrige en el siguiente ciclo */
    }
  }, []);

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString();
    setRecent((items) => items.map((n) => (n.read_at ? n : { ...n, read_at: now })));
    setUnreadCount(0);
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
    } catch {
      void refreshCount();
    }
  }, [refreshCount]);

  // Service worker (solo push): clic en una notificación con la app abierta y push recibido.
  useEffect(() => {
    void resyncPushSilently();
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; link?: string } | null;
      if (data?.type === 'cm-push') void refreshCount();
      if (data?.type === 'cm-navigate' && typeof data.link === 'string') {
        try {
          const url = new URL(data.link, window.location.origin);
          if (url.origin === window.location.origin) {
            router.push(`${url.pathname}${url.search}${url.hash}`);
          }
        } catch {
          /* enlace inválido */
        }
        void refreshCount();
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [refreshCount, router]);

  useEffect(() => {
    mounted.current = true;
    void refreshCount();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshCount();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshCount();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshCount]);

  const value = useMemo(
    () => ({
      unreadCount,
      recent,
      loadingRecent,
      refreshCount,
      loadRecent,
      markRead,
      markAllRead,
    }),
    [
      unreadCount,
      recent,
      loadingRecent,
      refreshCount,
      loadRecent,
      markRead,
      markAllRead,
    ],
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error('useNotifications debe usarse dentro de NotificationsProvider');
  }
  return ctx;
}

/** «hace 5 min», «ayer», «3 dic.» */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const diff = Math.max(0, now.getTime() - date.getTime());
  const min = Math.round(diff / 60_000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'ayer';
  if (days < 7) return `hace ${days} días`;
  return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
}
