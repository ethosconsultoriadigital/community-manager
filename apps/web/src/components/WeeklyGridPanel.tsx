'use client';

import { useMemo, useState } from 'react';
import { ClientScopeField } from '@/components/ClientScopeField';
import { ApiError, getStoredToken } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAssignedClients } from '@/lib/use-assigned-clients';

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function toKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Lunes de la semana de una fecha AAAA-MM-DD (calendario civil). */
export function mondayKey(dateKey: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toKey(d);
}

function weekLabel(monday: string): string {
  const [y, m, d] = monday.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const end = new Date(y, m - 1, d + 6);
  if (start.getMonth() === end.getMonth()) {
    return `${start.getDate()} al ${end.getDate()} de ${MONTHS[end.getMonth()]} de ${end.getFullYear()}`;
  }
  return `${start.getDate()} de ${MONTHS[start.getMonth()]} al ${end.getDate()} de ${MONTHS[end.getMonth()]} de ${end.getFullYear()}`;
}

/**
 * Descarga la «Parrilla semanal» en PDF: todas las publicaciones de un cliente
 * con fecha en la semana elegida, una página por publicación.
 */
export function WeeklyGridPanel() {
  const { user } = useAuth();
  const {
    clients,
    clientId,
    setClientId,
    selectedClient,
    showClientSelector,
    loading,
  } = useAssignedClients();
  const [day, setDay] = useState(() => toKey(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const monday = useMemo(() => mondayKey(day), [day]);

  // El PDF lo pueden generar owner, admin y manager (igual que la parrilla de Aprobaciones).
  if (!user || user.role === 'viewer') return null;
  if (loading) return null;

  async function download() {
    if (!clientId || !monday) {
      setError('Elige un cliente y una semana');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const token = getStoredToken();
      const base =
        typeof window !== 'undefined'
          ? '/api-backend'
          : (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000');
      const res = await fetch(`${base}/posts/parrilla-semanal/pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ clientId, weekStart: monday }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new ApiError(
          typeof body.message === 'string'
            ? body.message
            : 'No se pudo generar la parrilla semanal',
          res.status,
        );
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `parrilla-semanal-${monday}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage('Parrilla semanal descargada.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo descargar el PDF');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="parrilla-semanal"
      className="space-y-3 rounded-lg border border-line bg-canvas/60 p-4"
    >
      <div>
        <h2 className="text-sm font-medium text-ink">Parrilla semanal (PDF)</h2>
        <p className="text-xs text-muted">
          Todas las publicaciones del cliente con fecha en esa semana (pendientes, aprobadas,
          programadas, publicadas o con error), una página por publicación, para revisar y
          aprobar.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <ClientScopeField
          id="parrilla-client"
          clients={clients}
          clientId={clientId}
          onClientIdChange={setClientId}
          showSelector={showClientSelector}
          selectedClient={selectedClient}
          className="block min-w-[200px]"
        />
        <label className="block text-sm text-ink">
          <span className="mb-1 block text-xs font-medium text-muted">
            Semana (elige cualquier día de esa semana)
          </span>
          <input
            type="date"
            value={day}
            onChange={(e) => {
              setDay(e.target.value);
              setError(null);
              setMessage(null);
            }}
            className="rounded-md border border-line-strong bg-white px-3 py-2 text-sm text-ink"
          />
        </label>
        <button
          type="button"
          disabled={busy || !clientId || !monday}
          onClick={() => void download()}
          className="rounded-md bg-brand px-3 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-50"
        >
          {busy ? 'Generando PDF…' : 'Descargar parrilla semanal'}
        </button>
      </div>
      {monday && (
        <p className="text-xs text-muted">Semana del {weekLabel(monday)} (lunes a domingo).</p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {message && <p className="text-sm text-emerald-600">{message}</p>}
    </section>
  );
}
