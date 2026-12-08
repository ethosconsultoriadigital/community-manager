-- ============================================================
-- Notificaciones dentro de la app (campanita) — Fase 1
-- Solo aditiva e idempotente: se puede ejecutar más de una vez.
-- ============================================================

create table if not exists notifications (
  id          uuid        primary key default gen_random_uuid(),
  agency_id   uuid        not null references agencies(id) on delete cascade,
  user_id     uuid        not null references users(id) on delete cascade,
  client_id   uuid        references clients(id) on delete cascade,
  type        text        not null,
  title       text        not null,
  body        text,
  link        text,
  data        jsonb       not null default '{}'::jsonb,
  -- Avisos agrupados (lotes automáticos): mientras no se lea, se actualiza el mismo aviso.
  group_key   text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists idx_notifications_user_read_created
  on notifications (user_id, read_at, created_at desc);

create index if not exists idx_notifications_user_group
  on notifications (user_id, group_key);

create index if not exists idx_notifications_agency
  on notifications (agency_id);
