'use client';

import { apiFetch } from '@/lib/api';

export type PushSupport =
  /** El navegador no soporta notificaciones push. */
  | 'unsupported'
  /** iPhone/iPad en Safari: hay que agregarla a la pantalla de inicio primero. */
  | 'ios-needs-install'
  | 'supported';

export type PushStatus =
  | 'loading'
  | 'unsupported'
  | 'ios-needs-install'
  /** El servidor aún no tiene claves VAPID. */
  | 'server-off'
  | 'blocked'
  | 'off'
  | 'on';

export type PreferenceCategory = {
  type: string;
  label: string;
  in_app: boolean;
  push: boolean;
};

export type PreferencesResponse = {
  pushEnabled: boolean;
  devices: number;
  categories: PreferenceCategory[];
};

function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function getPushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const hasApis =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIos() && !isStandalone()) return 'ios-needs-install';
  return hasApis ? 'supported' : 'unsupported';
}

/** Registra /sw.js (solo push; no guarda caché). Nunca lanza. */
export async function registerPushWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/** Clave pública: del API (preferido) o de NEXT_PUBLIC_VAPID_PUBLIC_KEY. */
export async function getPublicKey(): Promise<string | null> {
  try {
    const res = await apiFetch<{ enabled: boolean; publicKey: string | null }>(
      '/notifications/push/public-key',
    );
    if (res.enabled && res.publicKey) return res.publicKey;
    if (!res.enabled) return null;
  } catch {
    /* usa el respaldo */
  }
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await registerPushWorker();
  if (!reg) return null;
  try {
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function readPushStatus(): Promise<PushStatus> {
  const support = getPushSupport();
  if (support !== 'supported') return support;
  if (Notification.permission === 'denied') return 'blocked';
  const key = await getPublicKey();
  if (!key) return 'server-off';
  if (Notification.permission !== 'granted') return 'off';
  return (await currentSubscription()) ? 'on' : 'off';
}

/** Pide permiso, suscribe este dispositivo y lo guarda en el servidor. */
export async function enablePush(): Promise<PushStatus> {
  const support = getPushSupport();
  if (support !== 'supported') return support;
  const key = await getPublicKey();
  if (!key) return 'server-off';
  setOptOut(false);
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'off';
  const reg = await registerPushWorker();
  if (!reg) throw new Error('No se pudo preparar el navegador para notificaciones');
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    // Si cambió la clave del servidor, la suscripción vieja ya no sirve.
    const current = sub.options?.applicationServerKey;
    const expected = urlBase64ToUint8Array(key);
    const same =
      current instanceof ArrayBuffer &&
      current.byteLength === expected.byteLength &&
      new Uint8Array(current).every((b, i) => b === expected[i]);
    if (current && !same) {
      await sub.unsubscribe().catch(() => undefined);
      sub = null;
    }
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    });
  }
  await apiFetch('/notifications/push/subscribe', {
    method: 'POST',
    body: JSON.stringify(sub.toJSON()),
  });
  return 'on';
}

const OPT_OUT_KEY = 'cm_push_off';

function setOptOut(value: boolean) {
  try {
    if (value) localStorage.setItem(OPT_OUT_KEY, '1');
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    /* modo privado */
  }
}

function optedOut(): boolean {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Al abrir la plataforma: si este navegador ya dio permiso y no se desactivó a mano,
 * vuelve a ligar la suscripción al usuario actual (p. ej. después de iniciar sesión).
 * No pide permiso ni muestra nada. Nunca lanza.
 */
export async function resyncPushSilently(): Promise<void> {
  try {
    if (getPushSupport() !== 'supported') return;
    await registerPushWorker();
    if (Notification.permission !== 'granted' || optedOut()) return;
    await enablePush();
  } catch {
    /* silencioso */
  }
}

/** Quita la suscripción de este dispositivo. */
export async function disablePush(): Promise<PushStatus> {
  setOptOut(true);
  const sub = await currentSubscription();
  if (sub) {
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => undefined);
    await apiFetch('/notifications/push/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint }),
    }).catch(() => undefined);
  }
  return 'off';
}

export function sendTestPush() {
  return apiFetch<{ sent: number; removed: number; failed: number }>(
    '/notifications/push/test',
    { method: 'POST' },
  );
}

export function loadPreferences() {
  return apiFetch<PreferencesResponse>('/notifications/preferences');
}

export function savePreferences(categories: PreferenceCategory[]) {
  return apiFetch<PreferencesResponse>('/notifications/preferences', {
    method: 'PUT',
    body: JSON.stringify({
      preferences: categories.map(({ type, in_app, push }) => ({ type, in_app, push })),
    }),
  });
}

/**
 * Al cerrar sesión: este dispositivo deja de recibir los avisos de ese usuario.
 * Disparar y olvidar; nunca bloquea el cierre de sesión.
 */
export function forgetDeviceOnLogout(token: string | null): void {
  if (!token || typeof window === 'undefined' || !('serviceWorker' in navigator))
    return;
  void (async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (!sub) return;
      const endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => undefined);
      await apiFetch(
        '/notifications/push/unsubscribe',
        { method: 'POST', body: JSON.stringify({ endpoint }) },
        token,
      ).catch(() => undefined);
    } catch {
      /* sin soporte o sin red: no pasa nada */
    }
  })();
}
