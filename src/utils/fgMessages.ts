// Teks & tautan yang dipakai bersama oleh panel admin, Portal Tim FG, dan Google Calendar.
// Murni (tanpa efek samping) agar mudah diuji dan dipakai ulang di server.

import {
  buildWhatsAppLink,
  extractLastThreeDigits,
  formatDateIndoLong,
  formatDayDateIndoLong,
  formatDayMonthIndo,
  sortPhotoCodesAscending
} from './formatters';

export const STUDIO_TIME_ZONE = 'Asia/Jakarta';

export interface FgChatSource {
  client_name?: string;
  campus?: string;
  photo_date?: string;
  session_time?: string;
  phone?: string;
}

/** "08:30 - 10:00" -> "08.30 - 10.00 WIB" (WIB ditambahkan bila belum ada zona waktu). */
export function formatSessionTimeLabel(raw?: string): string {
  const text = (raw || '').trim();
  if (!text) return '-';
  const dotted = text.replace(/(\d{1,2})\s*:\s*(\d{2})/g, '$1.$2');
  return /\b(WIB|WITA|WIT)\b/i.test(dotted) ? dotted : `${dotted} WIB`;
}

/** Format chat perkenalan FG ke klien (dikirim H-1). */
export function buildFgClientChatText(c: FgChatSource, photographerName: string): string {
  const clientName = c.client_name?.trim() || '-';
  const campus = c.campus?.trim() || '-';
  const fgName = photographerName?.trim() || '-';
  return [
    `Hai Kak ${clientName}! 👋`,
    '',
    `Perkenalkan, saya ${fgName}, fotografer dari *Bestari Graduation* yang akan mendampingi sesi foto wisuda Kakak pada:`,
    '',
    `📅 Hari, tanggal : ${formatDayDateIndoLong(c.photo_date)}`,
    `🎓 Kampus : ${campus}`,
    `⏰ Waktu : ${formatSessionTimeLabel(c.session_time)}`,
    '',
    'Sebelum sesi foto berlangsung, ada beberapa hal yang ingin saya konfirmasi terlebih dahulu:',
    '',
    '1. *Meetpoint:* Kakak ingin bertemu di titik mana? Apakah ada spot foto tertentu yang ingin dikunjungi?',
    '2. *Warna pakaian:* Boleh diinformasikan warna outfit yang akan Kakak gunakan?',
    '3. *Request foto:* Apakah ada referensi atau pose tertentu yang ingin dicoba? Jika ada, boleh langsung dikirim melalui chat ini.',
    '4. *Angle foto:* Kakak memiliki preferensi angle kanan, kiri, atau keduanya?',
    '',
    'Jika ada kebutuhan khusus lainnya, jangan ragu untuk menyampaikannya, ya, Kak.',
    '',
    'Terima kasih dan sampai bertemu di sesi foto nanti! 🤗📸'
  ].join('\n');
}

/** Blok DATA KLIEN + format chat (dipakai tombol "Salin Format Chat" di panel admin). */
export function buildFgBriefText(c: FgChatSource, photographerName: string): string {
  const cleanPhone = (c.phone || '').replace(/[^\d+]/g, '') || c.phone?.trim() || '-';
  return [
    '*DATA KLIEN*',
    `Nama : ${c.client_name?.trim() || '-'}`,
    `Tgl & Kampus : ${formatDateIndoLong(c.photo_date)} & ${c.campus?.trim() || '-'}`,
    `Nomor WA : ${cleanPhone}`,
    '',
    '---',
    '',
    '*FORMAT CHAT KE KLIEN*',
    '',
    buildFgClientChatText(c, photographerName)
  ].join('\n');
}

/** Tautan wa.me ke klien dengan format chat sudah terisi. Null bila nomor klien kosong. */
export function buildFgClientWaLink(c: FgChatSource, photographerName: string): string | null {
  const digits = (c.phone || '').replace(/\D/g, '');
  if (digits.length < 8) return null;
  return buildWhatsAppLink(c.phone || '', buildFgClientChatText(c, photographerName));
}

/** Tautan wa.me tanpa nomor tujuan (pengguna memilih kontak sendiri). */
export function buildWaShareLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export interface SessionRange {
  /** "YYYY-MM-DDTHH:mm:00" waktu lokal studio (WIB). */
  start: string;
  end: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Tanggal "YYYY-MM-DD" dari teks tanggal foto. Null bila tidak terbaca. */
export function normalizeIsoDate(dateStr?: string): string | null {
  const m = (dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/** Tanggal hari ini menurut zona waktu studio (WIB). */
export function todayIsoInStudioZone(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: STUDIO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const get = (t: string) => parts.find(p => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Selisih hari kalender (b - a) untuk tanggal "YYYY-MM-DD". */
export function diffDaysIso(a: string, b: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86400000);
}

/**
 * Rentang jam sesi dari teks bebas ("08:30 - 10:00", "21.00-22.00 WIB", "08.00").
 * Bila jam selesai tidak ada, dianggap 90 menit. Null bila tanggal/jam mulai tidak terbaca.
 */
export function parseSessionRange(dateStr?: string, timeText?: string): SessionRange | null {
  const date = normalizeIsoDate(dateStr);
  if (!date) return null;
  const times = Array.from((timeText || '').matchAll(/(\d{1,2})\s*[:.]\s*(\d{2})/g))
    .map(m => ({ h: Number(m[1]), min: Number(m[2]) }))
    .filter(t => t.h <= 23 && t.min <= 59);
  if (times.length === 0) return null;

  const startMin = times[0].h * 60 + times[0].min;
  let endMin = times.length > 1 ? times[1].h * 60 + times[1].min : startMin + 90;
  let endDate = date;
  if (endMin <= startMin) {
    // Jam selesai melewati tengah malam
    if (times.length > 1) endDate = addDaysIso(date, 1);
    else endMin = startMin + 90;
  }
  if (endMin >= 24 * 60) {
    endMin -= 24 * 60;
    endDate = addDaysIso(date, 1);
  }
  const toClock = (mins: number) => `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}:00`;
  return { start: `${date}T${toClock(startMin)}`, end: `${endDate}T${toClock(endMin)}` };
}

/** Nama file tanpa ekstensi, huruf kecil, untuk mencocokkan kode foto (IMG_0412.CR3 -> img_0412). */
export function photoCodeKey(fileOrCode: string): string {
  return (fileOrCode || '')
    .trim()
    .replace(/\.[^./\\]+$/, '')
    .trim()
    .toLowerCase();
}

export interface RawMatchResult {
  expected: number;
  found: number;
  missing: string[];
  complete: boolean;
}

/** Cocokkan daftar kode pilihan klien dengan nama file di folder RAW (abaikan ekstensi & huruf besar). */
export function matchRawFiles(selectedCodes: string[], rawFileNames: string[]): RawMatchResult {
  const uniqueCodes = Array.from(
    new Map(
      selectedCodes
        .filter(code => typeof code === 'string' && code.trim() !== '')
        .map(code => [photoCodeKey(code), code.trim()] as const)
    ).entries()
  );
  const available = new Set(rawFileNames.map(photoCodeKey));
  const missing = uniqueCodes.filter(([key]) => !available.has(key)).map(([, code]) => code);
  const expected = uniqueCodes.length;
  return {
    expected,
    found: expected - missing.length,
    missing,
    complete: expected > 0 && missing.length === 0
  };
}

/** Tautan Portal Tim FG, opsional langsung membuka detail satu klien. */
export function buildFgPortalUrl(origin: string, clientId?: string): string {
  const base = `${origin.replace(/\/+$/, '')}/?fg=1`;
  return clientId ? `${base}&client=${encodeURIComponent(clientId)}` : base;
}

/** Pesan pengingat upload RAW untuk FG (dikirim admin via WhatsApp). */
export function buildRawReminderText(params: {
  photographerName: string;
  clientName: string;
  campus?: string;
  missingCodes: string[];
  expected: number;
  rawFolderUrl?: string;
  portalUrl?: string;
}): string {
  const missingCount = params.missingCodes.length;
  const lines = [
    `Halo Kak ${params.photographerName || 'Tim FG'} 👋`,
    '',
    `Mengingatkan upload *RAW pilihan klien* untuk *${params.clientName}*${
      params.campus ? ` (${params.campus})` : ''
    }.`,
    missingCount > 0 && missingCount < params.expected
      ? `Sudah masuk ${params.expected - missingCount} dari ${params.expected} file. Yang belum ada:`
      : `Total ${params.expected} file. Daftar kode:`,
    params.missingCodes.slice(0, 60).join(', ') +
      (params.missingCodes.length > 60 ? `, dan ${params.missingCodes.length - 60} lainnya` : '')
  ];
  if (params.rawFolderUrl) lines.push('', `📁 Upload ke folder RAW: ${params.rawFolderUrl}`);
  if (params.portalUrl) lines.push(`🔗 Detail di Portal Tim FG: ${params.portalUrl}`);
  lines.push('', 'Nama file jangan diubah ya, Kak, supaya sistem bisa mendeteksi otomatis. Terima kasih! 🙏');
  return lines.join('\n');
}

/**
 * Teks daftar edit (dipakai admin & Portal FG):
 * nama klien, kampus, tanggal klien menyetor list, lalu 3 angka terakhir tiap kode foto (urut naik).
 */
export function buildEditListText(params: {
  clientName: string;
  campus: string;
  submittedAt?: string;
  codes: string[];
}): string {
  return [
    `Nama client: ${params.clientName}`,
    `Univ: ${params.campus}`,
    `Tgl penyerahan list: ${formatDayMonthIndo(params.submittedAt)}`,
    '',
    'Silahkan menuliskan 3 angka terakhir yang ada pada nama filenya :',
    ...sortPhotoCodesAscending(params.codes).map(
      (code, idx) => `${idx + 1}. ${extractLastThreeDigits(code)}`
    )
  ].join('\n');
}
