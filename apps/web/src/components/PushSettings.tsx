'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import {
  disablePush,
  enablePush,
  loadPreferences,
  readPushStatus,
  savePreferences,
  sendTestPush,
  type PreferenceCategory,
  type PushStatus,
} from '@/lib/push';

const STATUS_LABEL: Record<PushStatus, { text: string; tone: string }> = {
  loading: { text: 'Revisando…', tone: 'bg-canvas text-muted' },
  on: { text: 'Activadas', tone: 'bg-emerald-100 text-emerald-800' },
  off: { text: 'Desactivadas', tone: 'bg-canvas text-muted' },
  blocked: { text: 'Bloqueadas', tone: 'bg-red-100 text-red-700' },
  unsupported: { text: 'No compatibles', tone: 'bg-amber-100 text-amber-800' },
  'ios-needs-install': {
    text: 'Falta un paso en iPhone',
    tone: 'bg-amber-100 text-amber-800',
  },
  'server-off': { text: 'No disponibles aún', tone: 'bg-amber-100 text-amber-800' },
};

function StatusHelp({ status }: { status: PushStatus }) {
  if (status === 'ios-needs-install') {
    return (
      <ol className="list-decimal space-y-1 pl-5 text-xs text-muted">
        <li>
          Abre la plataforma en <strong className="text-ink">Safari</strong> (iPhone con
          iOS 16.4 o más nuevo).
        </li>
        <li>
          Pulsa el botón <strong className="text-ink">Compartir</strong> (cuadro con
          flecha) y elige{' '}
          <strong className="text-ink">«Agregar a pantalla de inicio»</strong>.
        </li>
        <li>
          Abre la plataforma desde el nuevo icono, entra a{' '}
          <strong className="text-ink">Perfil</strong> y pulsa{' '}
          <strong className="text-ink">
            Activar notificaciones en este dispositivo
          </strong>
          .
        </li>
      </ol>
    );
  }
  if (status === 'blocked') {
    return (
      <p className="text-xs text-muted">
        El navegador tiene bloqueadas las notificaciones de esta página. Pulsa el
        candado junto a la dirección, cambia{' '}
        <strong className="text-ink">Notificaciones</strong> a «Permitir» y recarga. En
        el celular: Ajustes del navegador → Notificaciones.
      </p>
    );
  }
  if (status === 'unsupported') {
    return (
      <p className="text-xs text-muted">
        Este navegador no admite notificaciones push. Usa Chrome, Edge, Firefox o Safari
        actualizados. Los avisos siguen llegando a la campanita.
      </p>
    );
  }
  if (status === 'server-off') {
    return (
      <p className="text-xs text-muted">
        Las notificaciones push todavía no están configuradas en el servidor. La
        campanita funciona igual.
      </p>
    );
  }
  if (status === 'on') {
    return (
      <p className="text-xs text-muted">
        Recibirás los avisos en este dispositivo aunque la plataforma esté cerrada.
        Actívalo en cada computadora o celular donde los quieras.
      </p>
    );
  }
  if (status === 'off') {
    return (
      <p className="text-xs text-muted">
        Actívalas para recibir los avisos como notificación de la computadora o del
        celular, aunque no tengas la plataforma abierta.
      </p>
    );
  }
  return null;
}

export type PushSettingsViewProps = {
  status: PushStatus;
  busy: boolean;
  message: string | null;
  error: string | null;
  categories: PreferenceCategory[] | null;
  savingPrefs: boolean;
  onEnable: () => void;
  onDisable: () => void;
  onTest: () => void;
  onToggle: (type: string, field: 'in_app' | 'push', value: boolean) => void;
  showPreferences?: boolean;
};

/** Vista sin lógica (también se usa para la vista previa con datos de ejemplo). */
export function PushSettingsView({
  status,
  busy,
  message,
  error,
  categories,
  savingPrefs,
  onEnable,
  onDisable,
  onTest,
  onToggle,
  showPreferences = true,
}: PushSettingsViewProps) {
  const label = STATUS_LABEL[status];
  const canEnable = status === 'off';
  return (
    <section className="space-y-4 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-medium text-ink">
          Notificaciones en este dispositivo
        </h2>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${label.tone}`}
        >
          {label.text}
        </span>
      </div>
      <StatusHelp status={status} />
      <div className="flex flex-wrap gap-2">
        {status === 'on' ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={onTest}
              className="rounded-md bg-brand px-3 py-1.5 text-sm text-white hover:bg-brand-hover disabled:opacity-50"
            >
              Enviar prueba
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onDisable}
              className="rounded-md border border-line-strong px-3 py-1.5 text-sm text-ink hover:bg-canvas disabled:opacity-50"
            >
              Desactivar en este dispositivo
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy || !canEnable}
            onClick={onEnable}
            className="rounded-md bg-brand px-3 py-1.5 text-sm text-white hover:bg-brand-hover disabled:opacity-50"
          >
            Activar notificaciones en este dispositivo
          </button>
        )}
      </div>
      {message && <p className="text-sm text-emerald-600">{message}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {showPreferences && categories && categories.length > 0 ? (
        <div className="border-t border-line pt-3">
          <p className="mb-2 text-xs font-medium text-ink">
            Qué avisos recibir{' '}
            {savingPrefs ? <span className="text-muted">· guardando…</span> : null}
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                <th className="pb-1 font-medium">Aviso</th>
                <th className="w-20 pb-1 text-center font-medium">Campanita</th>
                <th className="w-20 pb-1 text-center font-medium">Push</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.type} className="border-t border-line">
                  <td className="py-1.5 pr-2 text-ink">{c.label}</td>
                  <td className="py-1.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${c.label}: campanita`}
                      checked={c.in_app}
                      onChange={(e) => onToggle(c.type, 'in_app', e.target.checked)}
                    />
                  </td>
                  <td className="py-1.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${c.label}: push`}
                      checked={c.push}
                      onChange={(e) => onToggle(c.type, 'push', e.target.checked)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

function errorText(err: unknown, fallback: string) {
  return err instanceof ApiError || err instanceof Error
    ? err.message || fallback
    : fallback;
}

/** Activar push en este dispositivo + preferencias por tipo de aviso. */
export function PushSettings({
  showPreferences = true,
}: {
  showPreferences?: boolean;
}) {
  const [status, setStatus] = useState<PushStatus>('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<PreferenceCategory[] | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    let alive = true;
    readPushStatus()
      .then((s) => alive && setStatus(s))
      .catch(() => alive && setStatus('unsupported'));
    if (showPreferences) {
      loadPreferences()
        .then((p) => alive && setCategories(p.categories))
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [showPreferences]);

  const run = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }, []);

  const onEnable = () =>
    void run(async () => {
      try {
        const next = await enablePush();
        setStatus(next);
        if (next === 'on')
          setMessage('Listo: este dispositivo recibirá las notificaciones.');
        if (next === 'off') setError('No diste permiso. Puedes intentarlo de nuevo.');
      } catch (err) {
        setError(errorText(err, 'No se pudieron activar las notificaciones'));
      }
    });

  const onDisable = () =>
    void run(async () => {
      setStatus(await disablePush());
      setMessage('Este dispositivo ya no recibirá notificaciones push.');
    });

  const onTest = () =>
    void run(async () => {
      try {
        const r = await sendTestPush();
        if (r.sent > 0) {
          setMessage(
            `Prueba enviada a ${r.sent} ${r.sent === 1 ? 'dispositivo' : 'dispositivos'}. Debe aparecer en unos segundos.`,
          );
        } else {
          setError('No hay dispositivos activos. Vuelve a activar las notificaciones.');
          setStatus(await readPushStatus());
        }
      } catch (err) {
        setError(errorText(err, 'No se pudo enviar la prueba'));
      }
    });

  const onToggle = (type: string, field: 'in_app' | 'push', value: boolean) => {
    if (!categories) return;
    const previous = categories;
    const next = categories.map((c) =>
      c.type === type ? { ...c, [field]: value } : c,
    );
    setCategories(next);
    setSavingPrefs(true);
    savePreferences(next)
      .then((p) => setCategories(p.categories))
      .catch((err) => {
        setCategories(previous);
        setError(errorText(err, 'No se pudieron guardar las preferencias'));
      })
      .finally(() => setSavingPrefs(false));
  };

  return (
    <PushSettingsView
      status={status}
      busy={busy}
      message={message}
      error={error}
      categories={categories}
      savingPrefs={savingPrefs}
      onEnable={onEnable}
      onDisable={onDisable}
      onTest={onTest}
      onToggle={onToggle}
      showPreferences={showPreferences}
    />
  );
}

/** Franja breve para el panel de la campanita: solo aparece si falta activar en este dispositivo. */
export function PushPrompt() {
  const [status, setStatus] = useState<PushStatus>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    readPushStatus()
      .then((s) => alive && setStatus(s))
      .catch(() => alive && setStatus('unsupported'));
    return () => {
      alive = false;
    };
  }, []);

  if (status !== 'off' && status !== 'ios-needs-install') return null;

  return (
    <div className="border-b border-line bg-canvas px-4 py-2.5">
      {status === 'off' ? (
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-muted">
            Recibe estos avisos aunque la plataforma esté cerrada.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError(null);
              enablePush()
                .then(setStatus)
                .catch((err) => setError(errorText(err, 'No se pudo activar')))
                .finally(() => setBusy(false));
            }}
            className="shrink-0 rounded-md bg-brand px-2.5 py-1 text-xs text-white hover:bg-brand-hover disabled:opacity-50"
          >
            Activar notificaciones en este dispositivo
          </button>
        </div>
      ) : (
        <p className="text-xs text-muted">
          En iPhone: agrega la plataforma a la{' '}
          <strong className="text-ink">pantalla de inicio</strong> para recibir
          notificaciones (instrucciones en <strong className="text-ink">Perfil</strong>
          ).
        </p>
      )}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
