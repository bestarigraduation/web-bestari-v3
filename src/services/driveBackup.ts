import { getDriveAccessToken } from './googleDriveAuth';

export const BACKUP_FOLDER_ID = '1G-aquA7royLIcT5-D1SZ7lJ9YvpjKqWj';
export const BACKUP_FOLDER_URL =
  'https://drive.google.com/drive/folders/1G-aquA7royLIcT5-D1SZ7lJ9YvpjKqWj?usp=sharing';

const LAST_KEY = 'bestari_last_drive_backup';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export interface BackupResult {
  ok: boolean;
  message: string;
  skipped?: boolean;
}

export const getLastBackupAt = (): Date | null => {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
};

export const isWeeklyBackupDue = (): boolean => {
  const last = getLastBackupAt();
  return !last || Date.now() - last.getTime() >= WEEK_MS;
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Contoh: Backup-Bestari_23-Des-2026_09.05 */
export const buildBackupFileBase = (d: Date = new Date()): string =>
  `Backup-Bestari_${pad(d.getDate())}-${BULAN[d.getMonth()]}-${d.getFullYear()}_${pad(d.getHours())}.${pad(d.getMinutes())}`;

const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const buildClientsCsv = (clients: any[]): string => {
  const headers = [
    'Order ID', 'ID Portal', 'PIN Portal', 'Tahun', 'Status', 'Tgl Booking', 'Tgl Sesi Foto', 'Jam Sesi',
    'Wilayah', 'Paket', 'Kuota Edit', 'Total Tagihan', 'Terbayar', 'Status Pembayaran', 'Nama Klien',
    'Kampus', 'Fotografer', 'WhatsApp', 'Instagram', 'Link Drive', 'Add-on', 'Foto Dipilih', 'Catatan'
  ];
  const sorted = [...clients].sort(
    (a, b) =>
      (a.booking_year || 0) - (b.booking_year || 0) ||
      String(a.photo_date || '').localeCompare(String(b.photo_date || ''))
  );
  const rows = sorted.map(c => [
    c.order_id, c.client_id_display, c.portal_pin_display || '', c.booking_year, c.status, c.booking_date,
    c.photo_date, c.session_time, String(c.region_id || '').toUpperCase(), c.package_name, c.edit_quota,
    c.total_price || c.package_price, c.paid_amount, c.payment_status, c.client_name, c.campus,
    c.photographer, c.phone, c.instagram || '', c.drive_folder_url || '',
    (c.selected_addons || []).join('; '), (c.selected_photo_ids || []).join('; '), c.notes || ''
  ]);
  return '﻿' + [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
};

const uploadTextFile = async (
  token: string,
  fileName: string,
  mimeType: string,
  content: string
): Promise<{ ok: boolean; error?: string }> => {
  const boundary = `bestari_backup_${Date.now()}`;
  const meta = JSON.stringify({ name: fileName, mimeType, parents: [BACKUP_FOLDER_ID] });
  const body = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`,
      `--${boundary}\r\nContent-Type: ${mimeType}; charset=UTF-8\r\n\r\n`,
      content,
      `\r\n--${boundary}--`
    ],
    { type: `multipart/related; boundary=${boundary}` }
  );
  try {
    const res = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id&supportsAllDrives=true',
      { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      return { ok: false, error: err?.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Jaringan bermasalah' };
  }
};

let running = false;

/** Mengunggah CSV + JSON ke folder backup Google Drive. Nama file memuat tanggal backup. */
export const runDriveBackup = async (payload: any): Promise<BackupResult> => {
  if (running) return { ok: false, skipped: true, message: 'Backup sedang berjalan.' };
  const token = getDriveAccessToken();
  if (!token) {
    return { ok: false, message: 'Google Drive belum terhubung. Klik “Sign in with Google” dulu, lalu coba lagi.' };
  }
  running = true;
  try {
    const now = new Date();
    const base = buildBackupFileBase(now);
    const csv = buildClientsCsv(payload?.clients || []);
    const json = JSON.stringify(
      {
        export_version: '2027.1',
        generated_at: now.toISOString(),
        business: 'BESTARI GRADUATION (#WhereDreamsMeetReality)',
        data: payload
      },
      null,
      2
    );
    const r1 = await uploadTextFile(token, `${base}.csv`, 'text/csv', csv);
    if (!r1.ok) return { ok: false, message: `Backup gagal: ${r1.error}` };
    const r2 = await uploadTextFile(token, `${base}.json`, 'application/json', json);
    if (!r2.ok) return { ok: false, message: `CSV terunggah, JSON gagal: ${r2.error}` };
    try {
      localStorage.setItem(LAST_KEY, now.toISOString());
    } catch {
      /* abaikan */
    }
    return { ok: true, message: `Backup tersimpan di Google Drive: ${base} (.csv & .json)` };
  } finally {
    running = false;
  }
};
