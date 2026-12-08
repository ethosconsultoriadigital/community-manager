/** Categorías de aviso que el usuario puede activar o desactivar. */
export const NOTIFICATION_CATEGORIES = [
  { key: 'approvals', label: 'Aprobaciones (por aprobar, aprobada, rechazada)' },
  { key: 'publications', label: 'Publicaciones hechas' },
  { key: 'failures', label: 'Fallos al publicar' },
  { key: 'reconnect', label: 'Cuentas por reconectar' },
  { key: 'generation', label: 'Generación de foto, Reel o avatar' },
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]['key'];

const CATEGORY_KEYS = new Set<string>(NOTIFICATION_CATEGORIES.map((c) => c.key));

export function isNotificationCategory(value: unknown): value is NotificationCategory {
  return typeof value === 'string' && CATEGORY_KEYS.has(value);
}

/** Tipo de aviso → categoría de preferencias. */
export function categoryForType(type: string): NotificationCategory {
  switch (type) {
    case 'approval_requested':
    case 'post_approved':
    case 'post_rejected':
      return 'approvals';
    case 'post_published':
      return 'publications';
    case 'post_failed':
      return 'failures';
    case 'account_reconnect':
      return 'reconnect';
    default:
      return 'generation';
  }
}
