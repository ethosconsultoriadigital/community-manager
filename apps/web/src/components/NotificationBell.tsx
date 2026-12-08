'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  relativeTime,
  useNotifications,
  type AppNotification,
} from '@/lib/notifications';
import { PushPrompt } from '@/components/PushSettings';

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v3.3c0 .8-.3 1.6-.9 2.2L4.5 15.6c-.5.5-.1 1.4.6 1.4h13.8c.7 0 1.1-.9.6-1.4l-1.1-1.1c-.6-.6-.9-1.4-.9-2.2V9A5.5 5.5 0 0 0 12 3.5z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 19.5a2.5 2.5 0 0 0 5 0"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

const TYPE_DOT: Record<string, string> = {
  post_failed: 'bg-red-500',
  generation_failed: 'bg-red-500',
  account_reconnect: 'bg-amber-500',
  approval_requested: 'bg-brand',
  post_published: 'bg-emerald-500',
  post_approved: 'bg-emerald-500',
  generation_completed: 'bg-emerald-500',
  post_rejected: 'bg-slate-400',
};

export function NotificationRow({
  item,
  onOpen,
  compact = false,
}: {
  item: AppNotification;
  onOpen: (item: AppNotification) => void;
  compact?: boolean;
}) {
  const unread = !item.read_at;
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-canvas ${
        unread ? 'bg-brand/5' : ''
      }`}
    >
      <span
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TYPE_DOT[item.type] ?? 'bg-slate-400'} ${
          unread ? '' : 'opacity-40'
        }`}
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        <span
          className={`block text-sm ${unread ? 'font-semibold text-ink' : 'text-ink/80'}`}
        >
          {item.title}
        </span>
        {item.body ? (
          <span className={`block text-xs text-muted ${compact ? 'line-clamp-2' : ''}`}>
            {item.body}
          </span>
        ) : null}
        <span className="mt-0.5 block text-[11px] text-muted">
          {relativeTime(item.created_at)}
        </span>
      </span>
      {unread ? <span className="sr-only">Sin leer</span> : null}
    </button>
  );
}

/**
 * Campanita con contador de avisos sin leer y panel desplegable.
 * `align`: «sidebar» abre el panel a la derecha del menú; «header» lo abre bajo la barra móvil.
 */
export function NotificationBell({
  align = 'sidebar',
}: {
  align?: 'sidebar' | 'header';
}) {
  const router = useRouter();
  const { unreadCount, recent, loadingRecent, loadRecent, markRead, markAllRead } =
    useNotifications();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    void loadRecent();
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node))
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, loadRecent]);

  function openItem(item: AppNotification) {
    if (!item.read_at) void markRead(item.id);
    setOpen(false);
    if (item.link) router.push(item.link);
  }

  const badge = unreadCount > 99 ? '99+' : String(unreadCount);
  const panelPos =
    align === 'sidebar'
      ? 'left-full top-0 ml-3 w-[22rem]'
      : 'fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[22rem]';

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        title="Notificaciones"
        aria-label={
          unreadCount ? `Notificaciones: ${unreadCount} sin leer` : 'Notificaciones'
        }
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-lg border border-line-strong p-2 text-ink hover:bg-canvas"
      >
        <BellIcon />
        {unreadCount > 0 ? (
          <span className="absolute -right-1.5 -top-1.5 min-w-[1.15rem] rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-[1.15rem] text-white">
            {badge}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notificaciones"
          className={`z-50 overflow-hidden rounded-xl border border-line bg-surface shadow-xl ${
            align === 'sidebar' ? 'absolute' : ''
          } ${panelPos}`}
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notificaciones</p>
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={() => void markAllRead()}
              className="text-xs font-medium text-brand hover:underline disabled:cursor-default disabled:text-muted disabled:no-underline"
            >
              Marcar todo como leído
            </button>
          </div>
          <PushPrompt />
          <div className="max-h-[26rem] overflow-y-auto p-1.5">
            {loadingRecent && recent.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted">Cargando…</p>
            ) : recent.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted">
                No tienes notificaciones por ahora.
              </p>
            ) : (
              recent.map((item) => (
                <NotificationRow key={item.id} item={item} onOpen={openItem} compact />
              ))
            )}
          </div>
          <div className="border-t border-line px-4 py-2.5 text-center">
            <Link
              href="/notificaciones"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-brand hover:underline"
            >
              Ver todas
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
