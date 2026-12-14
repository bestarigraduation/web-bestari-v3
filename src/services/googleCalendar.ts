// Akses Google Calendar API memakai token Google admin (sama dengan token Drive).
// Acara dibuat di kalender utama akun admin, lalu FG diundang sebagai tamu.

import { getDriveAccessToken, GoogleApiError } from './googleDriveAuth';

const CALENDAR_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export type SendUpdates = 'all' | 'externalOnly' | 'none';

export interface CalendarEventBody {
  summary: string;
  description?: string;
  location?: string;
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
  attendees?: Array<{ email: string }>;
  transparency?: 'opaque' | 'transparent';
  reminders?: { useDefault: boolean; overrides?: Array<{ method: 'popup' | 'email'; minutes: number }> };
  guestsCanModify?: boolean;
  guestsCanInviteOthers?: boolean;
  status?: 'confirmed' | 'tentative' | 'cancelled';
}

/**
 * ID acara yang tetap per klien (base32hex: 0-9 & a-v). Dengan ID tetap, acara tidak
 * terduplikasi walaupun data penanda di database hilang atau proses terulang.
 */
export function buildDeterministicEventId(prefix: 'bgs' | 'bgr', clientId: string): string {
  const hex = Array.from(new TextEncoder().encode(clientId))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}${hex}`.slice(0, 1000);
}

async function calendarFetch(path: string, init: RequestInit): Promise<Response> {
  const token = getDriveAccessToken();
  if (!token) throw new GoogleApiError('Akun Google belum terhubung.', 401);
  return fetch(`${CALENDAR_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  });
}

async function toApiError(res: Response, fallback: string): Promise<GoogleApiError> {
  const err = await res.json().catch(() => null);
  const reason: string | undefined =
    err?.error?.errors?.[0]?.reason || err?.error?.details?.[0]?.reason || err?.error?.status;
  return new GoogleApiError(err?.error?.message || `${fallback} (HTTP ${res.status}).`, res.status, reason);
}

/** Buat acara dengan ID tetap; bila ID sudah ada (termasuk acara yang pernah dihapus), perbarui. */
export async function upsertCalendarEvent(
  eventId: string,
  body: CalendarEventBody,
  sendUpdates: SendUpdates
): Promise<string> {
  const insertRes = await calendarFetch(`?sendUpdates=${sendUpdates}`, {
    method: 'POST',
    body: JSON.stringify({ ...body, id: eventId })
  });
  if (insertRes.ok) {
    const data = (await insertRes.json()) as { id: string };
    return data.id;
  }
  if (insertRes.status !== 409) {
    throw await toApiError(insertRes, 'Gagal membuat acara Google Calendar');
  }
  return patchCalendarEvent(eventId, { ...body, status: 'confirmed' }, sendUpdates);
}

export async function patchCalendarEvent(
  eventId: string,
  body: Partial<CalendarEventBody>,
  sendUpdates: SendUpdates
): Promise<string> {
  const res = await calendarFetch(`/${encodeURIComponent(eventId)}?sendUpdates=${sendUpdates}`, {
    method: 'PATCH',
    body: JSON.stringify(body)
  });
  if (!res.ok) throw await toApiError(res, 'Gagal memperbarui acara Google Calendar');
  const data = (await res.json()) as { id: string };
  return data.id;
}

/** Hapus acara. Acara yang sudah tidak ada dianggap berhasil dihapus. */
export async function deleteCalendarEvent(eventId: string, sendUpdates: SendUpdates): Promise<void> {
  const res = await calendarFetch(`/${encodeURIComponent(eventId)}?sendUpdates=${sendUpdates}`, {
    method: 'DELETE'
  });
  if (res.ok || res.status === 404 || res.status === 410) return;
  throw await toApiError(res, 'Gagal menghapus acara Google Calendar');
}

export function isAuthExpiredError(err: unknown): boolean {
  return err instanceof GoogleApiError && err.status === 401;
}

/** Token valid tetapi belum punya izin Calendar (perlu login ulang Google). */
export function isMissingScopeError(err: unknown): boolean {
  if (!(err instanceof GoogleApiError) || err.status !== 403) return false;
  const reason = (err.reason || '').toLowerCase();
  return (
    reason.includes('insufficient') ||
    reason.includes('scope') ||
    /insufficient|scope/i.test(err.message)
  );
}
