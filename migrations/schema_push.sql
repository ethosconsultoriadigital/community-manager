-- ============================================================
-- Notificaciones push (Web Push) — Fase 2
-- Solo aditiva e idempotente: se puede ejecutar más de una vez.
-- ============================================================

-- Un registro por navegador/dispositivo donde el usuario activó las notificaciones.
create table if not exists push_subscriptions (
  id            uuid        primary key default gen_random_uuid(),
  user_id       uuid        not null references users(id) on delete cascade,
  endpoint      text        not null unique,
  p256dh        text        not null,
  auth          text        not null,
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);

create index if not exists idx_push_subscriptions_user
  on push_subscriptions (user_id);

-- Preferencias por categoría de aviso (approvals, publications, failures, reconnect, generation).
-- Si no hay fila para una categoría, se asume todo activado.
create table if not exists notification_preferences (
  user_id     uuid        not null references users(id) on delete cascade,
  type        text        not null,
  in_app      boolean     not null default true,
  push        boolean     not null default true,
  updated_at  timestamptz not null default now(),
  primary key (user_id, type)
);
