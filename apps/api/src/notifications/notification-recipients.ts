import type { NotificationRecipientCandidate } from '@cm/db';

/** Roles que reciben avisos de un cliente cuando lo tienen asignado. */
const ASSIGNED_ROLES = new Set(['manager', 'owner', 'admin']);

/**
 * Quién recibe un aviso:
 * - owner/admin activos de la agencia (ven todos los clientes);
 * - manager activos asignados a ese cliente (user_client_assignments).
 * Los viewer no reciben avisos (solo consultan). Si no hay cliente, solo owner/admin.
 * `onlyUserId` limita al usuario indicado, siempre que tenga acceso.
 * `excludeUserId` quita a quien hizo la acción (no se avisa a sí mismo).
 */
export function resolveRecipientIds(input: {
  agencyWide: NotificationRecipientCandidate[];
  assigned: NotificationRecipientCandidate[];
  onlyUserId?: string | null;
  excludeUserId?: string | null;
}): string[] {
  const ids = new Set<string>();
  for (const user of input.agencyWide) {
    if (user.is_active && (user.role === 'owner' || user.role === 'admin'))
      ids.add(user.id);
  }
  for (const user of input.assigned) {
    if (user.is_active && ASSIGNED_ROLES.has(user.role)) ids.add(user.id);
  }
  if (input.onlyUserId) {
    return ids.has(input.onlyUserId) ? [input.onlyUserId] : [];
  }
  if (input.excludeUserId) ids.delete(input.excludeUserId);
  return [...ids];
}

/** Suma un lote a un aviso agrupado existente. */
export function groupedCount(existingData: unknown, increment: number): number {
  const prev =
    existingData && typeof existingData === 'object' && !Array.isArray(existingData)
      ? Number((existingData as Record<string, unknown>).count ?? 1)
      : 1;
  return (Number.isFinite(prev) && prev > 0 ? prev : 1) + Math.max(1, increment);
}

/** AAAA-MM-DD en hora de México (para agrupar «hoy»). */
export function mexicoDayKey(at: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

export function snippet(text: string | null | undefined, max = 70): string {
  const clean = (text ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Sin texto';
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

export const PLATFORM_LABEL: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  threads: 'Threads',
  tiktok: 'TikTok',
  x: 'X',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
};

export function platformLabel(platform: string): string {
  return PLATFORM_LABEL[platform] ?? platform;
}

export function joinEs(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}
