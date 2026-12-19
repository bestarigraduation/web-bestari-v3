import type {
  BookingStatus,
  ClientBooking,
  FreelancePayoutItem,
  PhotographerProfile,
  PhotographerProfiles
} from '../types';

const ELIGIBLE_FREELANCE_STATUSES = new Set<BookingStatus>([
  'file_uploaded',
  'selection_pending',
  'selection_submitted',
  'editing',
  'final_access',
  'completed'
]);

/** Sesi baru masuk tanggungan bayar freelance sejak status 03 Photo Gallery ke atas. */
export function isSessionEligibleForFreelanceFee(status?: BookingStatus | string): boolean {
  return Boolean(status && ELIGIBLE_FREELANCE_STATUSES.has(status as BookingStatus));
}

/**
 * Mengubah rentang jam sesi (mis. "05:30 - 06:00", "08.00 - 09.30 WIB") menjadi durasi dalam menit.
 * Bila jam tidak lengkap/kosong, default 60 menit (1 jam).
 */
export function parseSessionDurationMinutes(sessionTime?: string): number {
  const raw = (sessionTime || '').trim();
  if (!raw) return 60;
  const matches = Array.from(raw.matchAll(/(\d{1,2})\s*[:.]\s*(\d{2})/g))
    .map(m => ({ h: Number(m[1]), min: Number(m[2]) }))
    .filter(t => t.h >= 0 && t.h <= 23 && t.min >= 0 && t.min <= 59);
  if (matches.length < 2) return 60;

  const startMin = matches[0].h * 60 + matches[0].min;
  let endMin = matches[1].h * 60 + matches[1].min;
  if (endMin <= startMin) endMin += 24 * 60;
  const diff = endMin - startMin;
  if (diff <= 0 || diff > 12 * 60) return 60;
  return diff;
}

export function formatDurationIndo(minutes: number): string {
  if (minutes <= 0) return '0 mnt';
  if (minutes < 60) return `${minutes} mnt`;
  const hours = minutes / 60;
  if (Number.isInteger(hours)) return `${hours} jam`;
  return `${hours.toFixed(1).replace('.', ',')} jam`;
}

/**
 * Hitung fee freelance untuk 1 sesi berdasarkan tarif per jam & aturan sesi <= 30 menit.
 * - fee_per_hour <= 0 -> 0 (Owner/Internal).
 * - Durasi <= 30 menit -> nominal pasti (jika mode 'fixed' & > 0), selain itu 50% dari tarif 1 jam.
 * - Durasi > 30 menit -> proporsional (durasi / 60) * fee_per_hour.
 */
export function calculateFreelanceSessionFee(
  profile: PhotographerProfile | undefined,
  durationMinutes: number
): number {
  const hourly = Math.max(0, Number(profile?.fee_per_hour || 0));
  if (hourly <= 0) return 0;

  if (durationMinutes <= 30) {
    if (profile?.half_hour_mode === 'fixed' && Number(profile.fee_half_hour_fixed || 0) > 0) {
      return Math.round(Number(profile.fee_half_hour_fixed));
    }
    return Math.round(hourly * 0.5);
  }

  return Math.round((durationMinutes / 60) * hourly);
}

function findProfileCaseInsensitive(
  profiles: PhotographerProfiles,
  fgName: string
): { key: string; profile?: PhotographerProfile } {
  if (profiles[fgName]) return { key: fgName, profile: profiles[fgName] };
  const target = fgName.trim().toLowerCase();
  for (const [k, v] of Object.entries(profiles)) {
    if (k.trim().toLowerCase() === target) return { key: k, profile: v };
  }
  return { key: fgName, profile: undefined };
}

export interface FreelanceSessionEntry {
  key: string;
  clientId: string;
  orderId: string;
  clientName: string;
  campus: string;
  photoDate: string;
  sessionTime: string;
  durationMinutes: number;
  durationLabel: string;
  packageName: string;
  status: BookingStatus;
  fee: number;
}

export interface FreelanceFgLedger {
  fgName: string;
  profileKey: string;
  feePerHour: number;
  halfHourMode: 'percent_50' | 'fixed';
  feeHalfHourFixed: number;
  sessions: FreelanceSessionEntry[];
  totalMinutes: number;
  totalFee: number;
  payouts: FreelancePayoutItem[];
  totalPaid: number;
  remainingDue: number;
}

export interface FreelanceFinanceSummary {
  ledgers: FreelanceFgLedger[];
  totalFreelanceFee: number;
  totalFreelancePaid: number;
  totalFreelanceDue: number;
  unpaidFgCount: number;
}

export function buildFreelanceFinanceSummary(
  clients: ClientBooking[],
  photographers: string[],
  profiles: PhotographerProfiles,
  selectedYear: number
): FreelanceFinanceSummary {
  const yearClients = clients.filter(c => c.booking_year === selectedYear);
  const sessionsByFg = new Map<string, FreelanceSessionEntry[]>();

  const pushSession = (fgRaw: string | undefined, entry: FreelanceSessionEntry) => {
    const fg = (fgRaw || '').trim();
    if (!fg || fg.toLowerCase() === 'belum ditugaskan' || fg.toLowerCase() === 'lainnya (ketik manual)') {
      return;
    }
    const { key } = findProfileCaseInsensitive(profiles, fg);
    const arr = sessionsByFg.get(key) || [];
    arr.push(entry);
    sessionsByFg.set(key, arr);
  };

  for (const c of yearClients) {
    if (!isSessionEligibleForFreelanceFee(c.status)) continue;

    const multi = Array.isArray(c.sessions) && c.sessions.length > 1 ? c.sessions : null;
    if (multi) {
      for (const s of multi) {
        const fg = (s.photographer || '').trim();
        const { profile } = findProfileCaseInsensitive(profiles, fg);
        const dur = parseSessionDurationMinutes(s.session_time || c.session_time);
        const fee = calculateFreelanceSessionFee(profile, dur);
        pushSession(fg, {
          key: `${c.id}::${s.id}`,
          clientId: c.id,
          orderId: c.order_id,
          clientName: c.client_name,
          campus: c.campus,
          photoDate: c.photo_date,
          sessionTime: s.session_time || c.session_time || '-',
          durationMinutes: dur,
          durationLabel: formatDurationIndo(dur),
          packageName: `${s.package_name} (Sesi ${s.session_no}/${multi.length})`,
          status: c.status,
          fee
        });
      }
      continue;
    }

    const rawFg = (c.photographer || '').trim();
    const splitFgs =
      rawFg && /[&+]/.test(rawFg)
        ? rawFg
            .split(/\s*[&+]\s*/)
            .map(n => n.trim())
            .filter(Boolean)
        : rawFg
        ? [rawFg]
        : [];

    for (let i = 0; i < splitFgs.length; i++) {
      const fg = splitFgs[i];
      const { profile } = findProfileCaseInsensitive(profiles, fg);
      const dur = parseSessionDurationMinutes(c.session_time);
      const fee = calculateFreelanceSessionFee(profile, dur);
      pushSession(fg, {
        key: splitFgs.length > 1 ? `${c.id}::fg${i + 1}` : c.id,
        clientId: c.id,
        orderId: c.order_id,
        clientName: c.client_name,
        campus: c.campus,
        photoDate: c.photo_date,
        sessionTime: c.session_time || '-',
        durationMinutes: dur,
        durationLabel: formatDurationIndo(dur),
        packageName: c.package_name,
        status: c.status,
        fee
      });
    }
  }

  // Kumpulkan semua nama FG yang memiliki tarif freelance (> 0) atau sudah punya riwayat payout di tahun terpilih
  const allFgKeys = new Set<string>();
  photographers.forEach(fg => {
    const { key, profile } = findProfileCaseInsensitive(profiles, fg);
    const hasFee = Number(profile?.fee_per_hour || 0) > 0;
    const hasPayouts = (profile?.payouts || []).some(p => p.year === selectedYear);
    if (hasFee || hasPayouts) allFgKeys.add(key);
  });
  for (const key of sessionsByFg.keys()) {
    const { profile } = findProfileCaseInsensitive(profiles, key);
    const hasFee = Number(profile?.fee_per_hour || 0) > 0;
    const hasPayouts = (profile?.payouts || []).some(p => p.year === selectedYear);
    if (hasFee || hasPayouts) allFgKeys.add(key);
  }

  const ledgers: FreelanceFgLedger[] = Array.from(allFgKeys)
    .map(fgKey => {
      const { profile } = findProfileCaseInsensitive(profiles, fgKey);
      const feePerHour = Math.max(0, Number(profile?.fee_per_hour || 0));
      const halfHourMode: 'percent_50' | 'fixed' =
        profile?.half_hour_mode === 'fixed' ? 'fixed' : 'percent_50';
      const feeHalfHourFixed = Math.max(0, Number(profile?.fee_half_hour_fixed || 0));
      const sessions = (sessionsByFg.get(fgKey) || []).sort((a, b) =>
        (b.photoDate || '').localeCompare(a.photoDate || '')
      );
      const totalMinutes = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);
      const totalFee = sessions.reduce((sum, s) => sum + s.fee, 0);
      const payouts = (profile?.payouts || [])
        .filter(p => p.year === selectedYear)
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const totalPaid = payouts.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const remainingDue = Math.max(0, totalFee - totalPaid);

      return {
        fgName: fgKey,
        profileKey: fgKey,
        feePerHour,
        halfHourMode,
        feeHalfHourFixed,
        sessions,
        totalMinutes,
        totalFee,
        payouts,
        totalPaid,
        remainingDue
      };
    })
    .filter(l => l.sessions.length > 0 || l.payouts.length > 0 || l.feePerHour > 0)
    .sort((a, b) => {
      if (b.remainingDue !== a.remainingDue) return b.remainingDue - a.remainingDue;
      return a.fgName.localeCompare(b.fgName, 'id', { sensitivity: 'base' });
    });

  const totalFreelanceFee = ledgers.reduce((sum, l) => sum + l.totalFee, 0);
  const totalFreelancePaid = ledgers.reduce((sum, l) => sum + l.totalPaid, 0);
  const totalFreelanceDue = ledgers.reduce((sum, l) => sum + l.remainingDue, 0);
  const unpaidFgCount = ledgers.filter(l => l.remainingDue > 0).length;

  return {
    ledgers,
    totalFreelanceFee,
    totalFreelancePaid,
    totalFreelanceDue,
    unpaidFgCount
  };
}
