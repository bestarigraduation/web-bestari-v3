import React, { useState, useMemo, useEffect } from 'react';
import { EmberSparks } from '../common/EmberSparks';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertCircle,
  AlertTriangle,
  Plus,
  ArrowRight,
  CheckCircle2,
  Camera,
  FolderOpen,
  DollarSign,
  Search,
  Hourglass,
  ShieldCheck,
  History,
  Download,
  Filter,
  Phone,
  UserX,
  Image as ImageIcon,
  PenLine,
  ExternalLink,
  Inbox
} from 'lucide-react';
import {
  ClientBooking,
  BookingRequest,
  Transaction,
  ActivityLogItem
} from '../../types';
import {
  formatRupiah,
  formatDateIndo,
  getStatusDetails,
  getAuditStatusLabel,
  buildWhatsAppLink
} from '../../utils/formatters';
import { CountUp } from '../common/CountUp';
import { LiveWeatherMapCard } from './LiveWeatherMapCard';

interface CommandCenterProps {
  clients: ClientBooking[];
  requests: BookingRequest[];
  transactions: Transaction[];
  logs: ActivityLogItem[];
  selectedYear: number;
  onNavigateTab: (tab: string) => void;
  onSelectClient: (client: ClientBooking) => void;
  onOpenNewBookingModal: () => void;
  onOpenNewTransactionModal: () => void;
  onFinishEditingAndOpenFinalAccess: (clientId: string) => void;
  onOpenClientPortal?: () => void;
  onOpenFgPortal?: () => void;
}

type AttentionCategory =
  | 'all'
  | 'no_fg'
  | 'editing_overdue'
  | 'editing_near'
  | 'selection_waiting'
  | 'other';

interface AttentionItem {
  id: string;
  category: Exclude<AttentionCategory, 'all'>;
  severity: 'critical' | 'high' | 'medium';
  badgeLabel: string;
  title: string;
  description: string;
  client: ClientBooking;
  waMessage?: string;
}

function parseYmdLocal(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  d.setHours(0, 0, 0, 0);
  return isNaN(d.getTime()) ? null : d;
}

function getDiffDaysFromAnchor(targetDateStr: string | undefined, anchorDate: Date): number | null {
  const target = parseYmdLocal(targetDateStr);
  if (!target) return null;
  return Math.round((target.getTime() - anchorDate.getTime()) / (1000 * 60 * 60 * 24));
}

export const CommandCenter: React.FC<CommandCenterProps> = ({
  clients,
  requests,
  transactions,
  logs,
  selectedYear,
  onNavigateTab,
  onSelectClient,
  onOpenNewBookingModal,
  onOpenNewTransactionModal,
  onFinishEditingAndOpenFinalAccess,
  onOpenClientPortal,
  onOpenFgPortal
}) => {
  // Audit Log filter states
  const [auditSearch, setAuditSearch] = useState('');
  const [auditTypeFilter, setAuditTypeFilter] = useState<string>('all');
  const [auditClientFilter, setAuditClientFilter] = useState<string>('all');
  const [auditAdminFilter, setAuditAdminFilter] = useState<string>('all');
  const [showAllAuditLogs, setShowAllAuditLogs] = useState(false);

  // Need Attention filter tab
  const [attentionFilter, setAttentionFilter] = useState<AttentionCategory>('all');

  // Filter by selected year
  const yearClients = clients.filter(c => c.booking_year === selectedYear);

  // Overview metrics
  const totalClients = yearClients.length;
  const upcomingSessions = yearClients.filter(
    c => c.status === 'confirmed' || c.status === 'photo_session'
  );
  const pendingPaymentsClients = yearClients.filter(c => c.payment_status === 'DP');
  const activeEditing = yearClients.filter(c => c.status === 'editing');
  const finalAccessClients = yearClients.filter(c => c.status === 'final_access');

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Operational anchor date (2027-02-12 while system clock is pre-2027, or today otherwise)
  const todayStr =
    selectedYear === 2027 && new Date().getFullYear() < 2027
      ? '2027-02-12'
      : (() => {
          const now = new Date();
          const y = now.getFullYear();
          const m = String(now.getMonth() + 1).padStart(2, '0');
          const d = String(now.getDate()).padStart(2, '0');
          return `${y}-${m}-${d}`;
        })();
  const anchorDate = useMemo(() => parseYmdLocal(todayStr) || new Date(), [todayStr]);

  // Live 24-hour flip clock (hours & minutes only)
  const [clockTime, setClockTime] = useState<{ hours: string; minutes: string }>(() => {
    const now = new Date();
    return {
      hours: String(now.getHours()).padStart(2, '0'),
      minutes: String(now.getMinutes()).padStart(2, '0')
    };
  });

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      setClockTime(prev => (prev.hours === hours && prev.minutes === minutes ? prev : { hours, minutes }));
    };
    updateClock();
    const timer = window.setInterval(updateClock, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Interactive 7-day Calendar state (starts from todayStr, can shift weeks)
  const [calendarWeekOffset, setCalendarWeekOffset] = useState(0);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(todayStr);

  useEffect(() => {
    setCalendarWeekOffset(0);
    setSelectedCalendarDate(todayStr);
  }, [todayStr]);

  const calendarDays = useMemo(() => {
    const dayLabels = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(anchorDate);
      d.setDate(anchorDate.getDate() + calendarWeekOffset * 7 + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const daySessions = clients
        .filter(c => c.status !== 'cancelled' && c.photo_date === iso)
        .sort((a, b) => (a.session_time || '').localeCompare(b.session_time || ''));
      return {
        iso,
        dayShort: dayLabels[d.getDay()],
        dayNum: d.getDate(),
        monthShort: new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(d),
        isToday: iso === todayStr,
        sessions: daySessions
      };
    });
  }, [anchorDate, calendarWeekOffset, clients, todayStr]);

  const calendarWeekSessions = useMemo(
    () => calendarDays.flatMap(d => d.sessions),
    [calendarDays]
  );

  const selectedDayObj = useMemo(
    () => calendarDays.find(d => d.iso === selectedCalendarDate) || calendarDays[0],
    [calendarDays, selectedCalendarDate]
  );

  const sessionsToday = yearClients.filter(c => c.photo_date === todayStr);
  const jpgUploadsPending = yearClients.filter(c => c.status === 'photo_session' && !c.file_uploaded);
  const selectionPending = yearClients.filter(
    c => c.status === 'selection_pending' || c.status === 'file_uploaded'
  );
  const editingDeadlinesNear = activeEditing.filter(c => {
    const diff = getDiffDaysFromAnchor(c.editing_deadline, anchorDate);
    return diff !== null && diff <= 3;
  });

  // Dynamic Need Attention items builder
  const attentionItems = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];

    yearClients.forEach(c => {
      if (c.status === 'cancelled') return;

      const hasNoFg =
        !c.photographer || c.photographer.trim() === '' || c.photographer === 'Belum Ditugaskan';

      // 1. Belum dapat fotografer (FG kosong)
      if (hasNoFg) {
        const photoDiff = getDiffDaysFromAnchor(c.photo_date, anchorDate);
        const isUrgentSession =
          c.status === 'photo_session' || (photoDiff !== null && photoDiff <= 3);
        items.push({
          id: `${c.id}-no-fg`,
          category: 'no_fg',
          severity: isUrgentSession ? 'critical' : 'high',
          badgeLabel: 'Belum Ada FG',
          title: `${c.client_name} belum memiliki fotografer (FG)`,
          description: `${c.order_id} · ${c.campus} · Jadwal foto ${formatDateIndo(
            c.photo_date
          )} (${getStatusDetails(c.status).label})`,
          client: c
        });
      }

      // 2 & 3. Editing melewati deadline / mendekati deadline
      if (c.status === 'editing' && c.editing_deadline) {
        const editDiff = getDiffDaysFromAnchor(c.editing_deadline, anchorDate);
        if (editDiff !== null && editDiff < 0) {
          const overdueDays = Math.abs(editDiff);
          items.push({
            id: `${c.id}-edit-overdue`,
            category: 'editing_overdue',
            severity: 'critical',
            badgeLabel: `Lewat Deadline +${overdueDays} Hari`,
            title: `Editing ${c.client_name} melewati deadline`,
            description: `${c.order_id} · Target selesai ${formatDateIndo(
              c.editing_deadline
            )} (${c.package_name}, ${c.edit_quota} foto)`,
            client: c
          });
        } else if (editDiff !== null && editDiff >= 0 && editDiff <= 3) {
          items.push({
            id: `${c.id}-edit-near`,
            category: 'editing_near',
            severity: editDiff === 0 ? 'critical' : 'high',
            badgeLabel: editDiff === 0 ? 'Deadline Hari Ini' : `Deadline H-${editDiff}`,
            title: `Editing ${c.client_name} mendekati deadline`,
            description: `${c.order_id} · Target selesai ${formatDateIndo(
              c.editing_deadline
            )} (${c.package_name}, ${c.edit_quota} foto)`,
            client: c
          });
        }
      }

      // 4. Klien belum melakukan pemilihan foto edit
      if (c.status === 'selection_pending' || c.status === 'file_uploaded') {
        const selDiff = getDiffDaysFromAnchor(c.selection_deadline, anchorDate);
        let badge = 'Belum Pilih Foto';
        let sev: 'critical' | 'high' | 'medium' = 'medium';
        if (selDiff !== null && selDiff < 0) {
          badge = `Seleksi Lewat +${Math.abs(selDiff)} Hari`;
          sev = 'high';
        } else if (selDiff !== null && selDiff <= 2) {
          badge = selDiff === 0 ? 'Batas Pilih Hari Ini' : `Batas Pilih H-${selDiff}`;
          sev = 'high';
        }
        items.push({
          id: `${c.id}-sel-wait`,
          category: 'selection_waiting',
          severity: sev,
          badgeLabel: badge,
          title: `${c.client_name} belum mengirim pilihan foto edit`,
          description: `${c.order_id} · ${c.campus} · Kuota ${c.edit_quota} foto${
            c.selection_deadline ? ` · Batas ${formatDateIndo(c.selection_deadline)}` : ''
          }`,
          client: c,
          waMessage: `Halo Kak ${c.client_name}, salam dari Bestari Graduation. Mengingatkan untuk memilih ${c.edit_quota} foto favorit melalui Client Portal (${c.order_id}) agar tim editor kami dapat segera memprosesnya ya Kak. Terima kasih!`
        });
      }

      // 5. Lainnya: Pelunasan tertunda saat/sesudah sesi, atau Final Access hampir tutup
      const photoDiff = getDiffDaysFromAnchor(c.photo_date, anchorDate);
      const isPostOrImminentSession =
        c.status === 'photo_session' ||
        c.status === 'file_uploaded' ||
        c.status === 'selection_pending' ||
        c.status === 'editing' ||
        c.status === 'final_access' ||
        (c.status === 'confirmed' && photoDiff !== null && photoDiff <= 1);

      if (c.payment_status === 'DP' && isPostOrImminentSession) {
        const remaining = Math.max(0, (c.total_price || c.package_price) - c.paid_amount);
        items.push({
          id: `${c.id}-pay-due`,
          category: 'other',
          severity: c.status === 'photo_session' || c.status === 'final_access' ? 'high' : 'medium',
          badgeLabel: 'Belum Lunas (DP)',
          title: `Tagihan pelunasan ${c.client_name} belum diverifikasi`,
          description: `${c.order_id} · Sisa tagihan ${formatRupiah(remaining)} · Tahap ${
            getStatusDetails(c.status).label
          }`,
          client: c,
          waMessage: `Halo Kak ${c.client_name}, menginformasikan sisa pelunasan paket ${c.package_name} sebesar ${formatRupiah(
            remaining
          )} untuk pesanan ${c.order_id} dapat ditransfer ke SeaBank 901507540052 a/n Ivandra Bagus Pranata ya Kak. Terima kasih!`
        });
      }

      if (c.status === 'final_access' && c.final_access_expires_at) {
        const expDiff = getDiffDaysFromAnchor(c.final_access_expires_at, anchorDate);
        if (expDiff !== null && expDiff >= 0 && expDiff <= 2) {
          items.push({
            id: `${c.id}-final-exp`,
            category: 'other',
            severity: 'high',
            badgeLabel: expDiff === 0 ? 'Akses Habis Hari Ini' : `Akses Sisa ${expDiff} Hari`,
            title: `Masa unduh Final Delivery ${c.client_name} hampir habis`,
            description: `${c.order_id} · Akses berakhir ${formatDateIndo(
              c.final_access_expires_at
            )}. Ingatkan klien segera download file.`,
            client: c,
            waMessage: `Halo Kak ${c.client_name}, akses unduh file final Bestari Graduation (${c.order_id}) tersisa hingga ${formatDateIndo(
              c.final_access_expires_at
            )}. Segera unduh & amankan seluruh file JPG dan Edited Files sebelum link otomatis ditutup ya Kak!`
          });
        }
      }
    });

    const severityRank = { critical: 0, high: 1, medium: 2 };
    return items.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  }, [yearClients, anchorDate]);

  const attentionCounts = useMemo(() => {
    return {
      all: attentionItems.length,
      no_fg: attentionItems.filter(i => i.category === 'no_fg').length,
      editing_overdue: attentionItems.filter(i => i.category === 'editing_overdue').length,
      editing_near: attentionItems.filter(i => i.category === 'editing_near').length,
      selection_waiting: attentionItems.filter(i => i.category === 'selection_waiting').length,
      other: attentionItems.filter(i => i.category === 'other').length
    };
  }, [attentionItems]);

  const visibleAttentionItems = useMemo(() => {
    if (attentionFilter === 'all') return attentionItems;
    return attentionItems.filter(i => i.category === attentionFilter);
  }, [attentionItems, attentionFilter]);

  // Audit Log filtering & derived values
  const uniqueAdminIds = Array.from(
    new Set(logs.map(l => l.admin_user_id || 'ADM-001'))
  ).sort();

  const stateTransitionCount = logs.filter(
    l => l.event_type === 'state_transition' || Boolean(l.from_status && l.to_status)
  ).length;

  const filteredAuditLogs = logs.filter(log => {
    const isTransition =
      log.event_type === 'state_transition' || Boolean(log.from_status && log.to_status);

    if (auditTypeFilter === 'state_transition' && !isTransition) return false;
    if (auditTypeFilter === 'payment' && log.event_type !== 'payment') return false;
    if (auditTypeFilter === 'data_update' && log.event_type !== 'data_update') return false;
    if (auditTypeFilter === 'portal_action' && log.event_type !== 'portal_action') return false;

    if (auditClientFilter !== 'all') {
      if (log.order_id !== auditClientFilter && log.client_id !== auditClientFilter) {
        return false;
      }
    }

    if (auditAdminFilter !== 'all') {
      if ((log.admin_user_id || 'ADM-001') !== auditAdminFilter) {
        return false;
      }
    }

    if (auditSearch.trim()) {
      const q = auditSearch.toLowerCase();
      const haystack = [
        log.timestamp,
        log.admin_user_id,
        log.actor,
        log.action,
        log.details,
        log.order_id || '',
        log.client_name || '',
        getAuditStatusLabel(log.from_status),
        getAuditStatusLabel(log.to_status)
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  const visibleAuditLogs = showAllAuditLogs
    ? filteredAuditLogs
    : filteredAuditLogs.slice(0, 10);

  const handleExportAuditCsv = () => {
    const headers = [
      'Timestamp',
      'Admin User ID',
      'Actor',
      'Order ID',
      'Client Name',
      'Event Type',
      'From Status',
      'To Status',
      'Details'
    ];
    const rows = filteredAuditLogs.map(log => [
      log.timestamp,
      log.admin_user_id || 'ADM-001',
      log.actor,
      log.order_id || '-',
      log.client_name || '-',
      log.event_type || 'activity',
      log.from_status ? getAuditStatusLabel(log.from_status) : '-',
      log.to_status ? getAuditStatusLabel(log.to_status) : '-',
      `"${(log.details || '').replace(/"/g, '""')}"`
    ]);

    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bestari-audit-log-${selectedYear}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Combined compact timeline for "Aktivitas Terbaru & Jadwal Hari Ini"
  const compactFeedItems = useMemo(() => {
    const sessionEntries = sessionsToday.slice(0, 3).map(s => ({
      id: `today-${s.id}`,
      kind: 'session' as const,
      title: `${s.client_name} (${s.campus || '-'})`,
      meta: `${s.session_time} · FG ${s.photographer?.trim() || 'Belum Diisi'}`,
      client: s
    }));

    const logEntries = logs.slice(0, Math.max(2, 4 - sessionEntries.length)).map(log => {
      const matched = clients.find(c => c.id === log.client_id || c.order_id === log.order_id);
      return {
        id: `log-${log.id}`,
        kind: 'log' as const,
        title: log.order_id ? `${log.order_id} · ${log.client_name || log.action}` : log.action,
        meta: `${log.details} (${log.timestamp})`,
        client: matched
      };
    });

    return [...sessionEntries, ...logEntries].slice(0, 4);
  }, [sessionsToday, logs, clients]);

  // Recent client previews for Upcoming & Editing cards
  const upcomingPreview = useMemo(() => {
    return [...upcomingSessions]
      .sort((a, b) => (a.photo_date || '').localeCompare(b.photo_date || ''))
      .slice(0, 3);
  }, [upcomingSessions]);

  const editingPreview = useMemo(() => {
    return [...activeEditing]
      .sort((a, b) => (a.editing_deadline || '').localeCompare(b.editing_deadline || ''))
      .slice(0, 3);
  }, [activeEditing]);

  const formatShortDate = (dateStr?: string) => {
    const d = parseYmdLocal(dateStr);
    if (!d) return '-';
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(d);
  };

  const formatDeadlineTag = (dateStr?: string) => {
    const diff = getDiffDaysFromAnchor(dateStr, anchorDate);
    if (diff === null) return '-';
    if (diff < 0) return `+${Math.abs(diff)} hari`;
    if (diff === 0) return 'Hari ini';
    return `H-${diff}`;
  };

  // Full 12-month photo session trend (Jan-Des) for selectedYear based strictly on photo_date
  const bookingTrend = useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const counts = new Array(12).fill(0) as number[];
    clients.forEach(c => {
      if (c.status === 'cancelled') return;
      const src = String(c.photo_date || '').trim();
      const match = /^(\d{4})-(\d{2})-\d{2}/.exec(src);
      if (!match) return;
      const y = Number(match[1]);
      const m = Number(match[2]) - 1;
      if (y === selectedYear && m >= 0 && m < 12) {
        counts[m] += 1;
      }
    });
    return monthNames.map((label, idx) => ({ label, value: counts[idx] }));
  }, [clients, selectedYear]);

  const trendChart = useMemo(() => {
    const width = 360;
    const top = 20;
    const bottom = 96;
    const n = bookingTrend.length;
    const maxVal = Math.max(1, ...bookingTrend.map(p => p.value));
    const step = n > 1 ? (width - 32) / (n - 1) : 0;
    const coords = bookingTrend.map((p, i) => ({
      x: 16 + i * step,
      y: bottom - (p.value / maxVal) * (bottom - top),
      ...p
    }));
    let line = '';
    coords.forEach((c, i) => {
      if (i === 0) {
        line = `M ${c.x} ${c.y}`;
      } else {
        const prev = coords[i - 1];
        const midX = (prev.x + c.x) / 2;
        line += ` C ${midX} ${prev.y}, ${midX} ${c.y}, ${c.x} ${c.y}`;
      }
    });
    const area = coords.length
      ? `${line} L ${coords[coords.length - 1].x} ${bottom} L ${coords[0].x} ${bottom} Z`
      : '';
    const peakIndex = coords.reduce((best, c, i) => (c.value > coords[best].value ? i : best), 0);
    return { coords, line, area, bottom, maxVal, peakIndex };
  }, [bookingTrend]);

  return (
    <div className="dashboard-container-90 space-y-4 sm:space-y-6 font-ui-inter">
      {/* ABOVE THE FOLD: Hero + Need Attention + Live Map (8 cols) and KALENDER + Trend Chart + Editing (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-3.5 sm:gap-[18px] lg:min-h-[calc(100svh-164px)]">
        {/* HERO CARD: Left Spaced Copy + Flush Right Enlarged Portrait & 24h Flip-Clock */}
        <section className="lg:col-span-8 lg:row-start-1 bestari-hero-glass relative overflow-hidden rounded-[20px] flex flex-col md:flex-row">
          <div aria-hidden="true" className="hero-embers-subtle absolute inset-0 pointer-events-none opacity-45">
            <EmberSparks count={10} rise="-260px" />
          </div>

          {/* Left Copy & Quick Actions Column */}
          <div className="relative z-10 flex-1 min-w-0 p-4 sm:p-6 lg:pl-8 lg:pr-6 lg:py-7 flex flex-col justify-between gap-5 sm:gap-6">
            <div>
              <div className="flex items-center gap-2 text-[9.5px] sm:text-[11px] font-bold tracking-[0.14em] uppercase text-[#D9B878] mb-4 sm:mb-5">
                <span className="hidden sm:block h-px w-6 bg-[#D9B878]" aria-hidden="true" />
                <span>Command Center</span>
              </div>

              <h1 className="font-display-figtree text-[22px] sm:text-[31px] lg:text-[36px] font-bold leading-[1.14] tracking-[-0.025em] text-[#F6F1E6]">
                Make Today Amazing,{' '}
                <span className="text-[#E2C185] whitespace-nowrap">Be Star!</span>
              </h1>

              <blockquote className="mt-4 sm:mt-5 sm:border-l-2 sm:border-[#D9B878]/65 sm:pl-4">
                <p className="text-[12px] sm:text-[14.5px] italic text-[#CFD4E0] leading-relaxed max-w-[46ch]">
                  “Your time is limited, so don't waste it living someone else's life.”
                </p>
                <footer className="mt-1.5 text-[11.5px] sm:text-[13px] font-semibold not-italic text-[#E2C185]">
                  — Steve Jobs.
                </footer>
              </blockquote>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={onOpenNewBookingModal}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full text-[12px] font-bold text-[#0B0C0F] bg-gradient-to-br from-[#E2C185] to-[#C7A362] shadow-[inset_0_1px_0_rgba(255,250,235,0.45),0_10px_24px_-10px_rgba(217,184,120,0.7)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Tambah Booking</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('requests')}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full text-[12px] font-medium text-[#ECE9E2] bg-[#141926]/65 hover:bg-[#1E2538]/80 backdrop-blur-xl border border-white/[0.15] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Inbox className="w-3.5 h-3.5 text-[#D9B878] shrink-0" aria-hidden="true" />
                <span>Requests ({requests.length})</span>
              </button>

              <button
                type="button"
                onClick={onOpenNewTransactionModal}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full text-[12px] font-medium text-[#ECE9E2] bg-[#141926]/65 hover:bg-[#1E2538]/80 backdrop-blur-xl border border-white/[0.15] transition-colors cursor-pointer whitespace-nowrap"
              >
                <DollarSign className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Catat Transaksi</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('database')}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full text-[12px] font-medium text-[#ECE9E2] bg-[#141926]/65 hover:bg-[#1E2538]/80 backdrop-blur-xl border border-white/[0.15] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5 text-[#9CA1AD] shrink-0" aria-hidden="true" />
                <span>Cari Klien</span>
              </button>
            </div>
          </div>

          {/* Right Editorial Column: Flush Top/Right Enlarged Portrait (Raised Head) + 24-Hour Flip Clock */}
          <div className="relative z-10 w-full md:w-[252px] xl:w-[274px] shrink-0 border-t md:border-t-0 md:border-l border-white/[0.12] bg-[#0B0E17]/40 flex flex-row md:flex-col items-stretch">
            <div className="relative flex-1 min-h-[140px] sm:min-h-[195px] md:min-h-[212px] overflow-hidden bg-[#0D1017]">
              <img
                src="/images/bestari/hero-portrait.webp"
                alt="Potret wisudawan Bestari Graduation"
                width={274}
                height={230}
                fetchPriority="high"
                className="w-full h-full object-cover object-[center_36%] scale-[1.12] origin-[center_30%]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-10 pointer-events-none"
                style={{
                  background: 'linear-gradient(180deg, rgba(11,14,23,0) 0%, rgba(11,14,23,0.72) 100%)'
                }}
              />
            </div>

            {/* 24-Hour Flip Clock (HH : MM only, no seconds, no date) */}
            <div
              aria-label={`Jam saat ini ${clockTime.hours}:${clockTime.minutes}`}
              className="px-4 py-3 md:px-3 md:py-2.5 border-l md:border-l-0 md:border-t border-white/[0.12] bg-[#0B0E17]/65 backdrop-blur-xl flex items-center justify-center gap-1.5 shrink-0"
            >
              <span className="bestari-flip-tile w-[56px] h-[44px] sm:w-[64px] sm:h-[48px] flex items-center justify-center font-figure-inter text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] text-[#F6F1E6] leading-none select-none">
                {clockTime.hours}
              </span>
              <span className="font-figure-inter text-[24px] sm:text-[26px] font-bold text-[#E2C185] leading-none pb-0.5 select-none">
                :
              </span>
              <span className="bestari-flip-tile w-[56px] h-[44px] sm:w-[64px] sm:h-[48px] flex items-center justify-center font-figure-inter text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] text-[#F6F1E6] leading-none select-none">
                {clockTime.minutes}
              </span>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: 1. KALENDER (7 Days) -> 2. TREN SESI FOTO -> 3. EDITING */}
        <div className="lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:row-span-2 flex flex-col gap-3.5 sm:gap-[18px] min-w-0">
          {/* 1. KALENDER (7-Day Interactive Photo Session Strip) */}
          <section className="bestari-glass rounded-[20px] p-4 sm:px-5 sm:py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-[11px] sm:text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#C8CDD8]">
                  Kalender
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold font-figure-inter bg-[#D9B878]/18 border border-[#D9B878]/35 text-[#EBCF98] whitespace-nowrap">
                  {calendarWeekSessions.length} Sesi
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {calendarWeekOffset !== 0 && (
                  <button
                    type="button"
                    data-no-scale
                    onClick={() => {
                      setCalendarWeekOffset(0);
                      setSelectedCalendarDate(todayStr);
                    }}
                    className="px-2 h-7 rounded-full text-[10.5px] font-semibold text-[#E2C185] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] cursor-pointer"
                  >
                    Hari ini
                  </button>
                )}
                <button
                  type="button"
                  data-no-scale
                  onClick={() => setCalendarWeekOffset(w => w - 1)}
                  aria-label="Minggu sebelumnya"
                  className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.12] flex items-center justify-center text-[#D0D5E0] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-no-scale
                  onClick={() => setCalendarWeekOffset(w => w + 1)}
                  aria-label="Minggu berikutnya"
                  className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.12] flex items-center justify-center text-[#D0D5E0] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 7-Day Capsule Strip */}
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map(day => {
                const isSelected = selectedDayObj?.iso === day.iso;
                const hasSessions = day.sessions.length > 0;
                return (
                  <button
                    key={day.iso}
                    type="button"
                    data-no-scale
                    onClick={() => setSelectedCalendarDate(day.iso)}
                    className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-gradient-to-b from-[#E2C488] to-[#C8A565] text-[#0B0D12] border-[#EBCF98] shadow-[0_6px_16px_-6px_rgba(217,184,120,0.7)]'
                        : day.isToday
                        ? 'bg-white/[0.1] text-[#F6F1E6] border-[#D9B878]/45 hover:bg-white/[0.14]'
                        : 'bg-white/[0.04] text-[#C8CDD8] border-white/[0.08] hover:bg-white/[0.09]'
                    }`}
                  >
                    <span
                      className={`text-[9.5px] font-semibold uppercase tracking-[0.04em] ${
                        isSelected ? 'text-[#0B0D12]/80' : 'text-[#9AA1B2]'
                      }`}
                    >
                      {day.dayShort}
                    </span>
                    <span className="font-figure-inter text-[14px] font-bold leading-tight mt-0.5">
                      {day.dayNum}
                    </span>
                    <span className="mt-1 h-[5px] flex items-center gap-0.5">
                      {hasSessions ? (
                        day.sessions.slice(0, 3).map((s, idx) => (
                          <span
                            key={`${s.id}-${idx}`}
                            className={`w-[4.5px] h-[4.5px] rounded-full ${
                              isSelected ? 'bg-[#0B0D12]' : 'bg-[#E2C185]'
                            }`}
                          />
                        ))
                      ) : (
                        <span className="w-1 h-1 rounded-full opacity-0" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Session List for Selected Day (or Next 7 Days fallback if selected day is empty) */}
            <div className="space-y-1.5 pt-1 border-t border-white/[0.08]">
              {selectedDayObj && selectedDayObj.sessions.length > 0 ? (
                selectedDayObj.sessions.slice(0, 3).map(s => (
                  <button
                    key={s.id}
                    type="button"
                    data-no-scale
                    onClick={() => onSelectClient(s)}
                    className="w-full text-left px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-between gap-2 transition-colors cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[#F6F1E6] truncate">
                        {s.client_name}
                      </div>
                      <div className="text-[11px] text-[#A8AEBC] truncate">
                        {s.session_time || 'Jam fleksibel'} · {s.campus || '-'}
                      </div>
                    </div>
                    <ArrowRight
                      className="w-3.5 h-3.5 text-[#D9B878] shrink-0 group-hover:translate-x-0.5 transition-transform"
                      aria-hidden="true"
                    />
                  </button>
                ))
              ) : calendarWeekSessions.length > 0 ? (
                <>
                  <div className="text-[10.5px] text-[#9FA5B5] px-0.5">
                    Tidak ada sesi tgl {selectedDayObj?.dayNum} {selectedDayObj?.monthShort} · Jadwal 7 hari ini:
                  </div>
                  {calendarWeekSessions.slice(0, 2).map(s => (
                    <button
                      key={s.id}
                      type="button"
                      data-no-scale
                      onClick={() => onSelectClient(s)}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-between gap-2 transition-colors cursor-pointer group"
                    >
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-[#F6F1E6] truncate">
                          {s.client_name}{' '}
                          <span className="font-normal text-[#E2C185]">· {formatShortDate(s.photo_date)}</span>
                        </div>
                        <div className="text-[10.5px] text-[#A8AEBC] truncate">
                          {s.session_time || '-'} · {s.campus || '-'}
                        </div>
                      </div>
                      <ArrowRight
                        className="w-3.5 h-3.5 text-[#D9B878] shrink-0 group-hover:translate-x-0.5 transition-transform"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </>
              ) : (
                <div className="py-2 px-1 flex items-center justify-between gap-2 text-[11.5px] text-[#9FA5B5]">
                  <span>Belum ada sesi foto di 7 hari ini.</span>
                  <button
                    type="button"
                    onClick={() => scrollToSection('upcoming-sessions')}
                    className="text-[#E2C185] font-semibold hover:underline cursor-pointer shrink-0"
                  >
                    Semua Jadwal
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* 2. TREN SESI FOTO (Middle Card) */}
          <section className="bestari-glass cd-card-wash rounded-[20px] p-4 sm:px-5 sm:py-[16px] flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.08em] text-[#B4BAC8]">
                  Tren Sesi Foto {selectedYear}
                </h2>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-figure-inter text-[24px] sm:text-[28px] font-bold leading-none text-[#F6F1E6]">
                    <CountUp value={totalClients} />
                  </span>
                  <span className="text-[11px] sm:text-[12px] font-semibold text-[#42C98A]">
                    Total Klien · Aktif
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('database')}
                className="inline-flex items-center gap-1 text-[11px] sm:text-[12px] font-semibold text-[#E2C185] hover:underline cursor-pointer min-h-[30px] shrink-0"
              >
                <span>Main Database</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              data-no-scale
              onClick={() => onNavigateTab('database')}
              aria-label="Buka Main Database dari grafik tren booking"
              className="block w-full cursor-pointer"
            >
              <svg viewBox="0 0 360 116" className="block w-full h-auto">
                <defs>
                  <linearGradient id="bestariTrendArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D9B878" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#D9B878" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <line x1="8" y1="96" x2="352" y2="96" stroke="rgba(255,255,255,0.08)" />
                {trendChart.coords.map((c, i) => (
                  <rect
                    key={`bar-${c.label}`}
                    x={c.x - 6}
                    y={c.y}
                    width="12"
                    height={Math.max(2, trendChart.bottom - c.y)}
                    rx="3"
                    fill={
                      c.value > 0 && i === trendChart.peakIndex
                        ? 'rgba(217,184,120,0.48)'
                        : c.value > 0
                        ? 'rgba(217,184,120,0.22)'
                        : 'rgba(217,184,120,0.06)'
                    }
                  />
                ))}
                {trendChart.area && <path d={trendChart.area} fill="url(#bestariTrendArea)" />}
                {trendChart.line && (
                  <path d={trendChart.line} fill="none" stroke="#E2C185" strokeWidth="2.2" strokeLinecap="round" />
                )}
                {trendChart.coords.map((c, i) =>
                  c.value > 0 ? (
                    <g key={`pt-${c.label}`}>
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={i === trendChart.peakIndex ? 4.5 : 3}
                        fill="#EBCF98"
                        stroke="#0B0D12"
                        strokeWidth="1.6"
                      />
                      <text
                        x={c.x}
                        y={Math.max(10, c.y - 8)}
                        textAnchor="middle"
                        fill={i === trendChart.peakIndex ? '#EBCF98' : '#C4C9D6'}
                        fontSize="9.5"
                        fontWeight={i === trendChart.peakIndex ? 700 : 600}
                      >
                        {c.value}
                      </text>
                    </g>
                  ) : null
                )}
                {trendChart.coords.map((c, i) => (
                  <text
                    key={`lbl-${c.label}`}
                    x={c.x}
                    y="112"
                    textAnchor="middle"
                    fill={c.value > 0 && i === trendChart.peakIndex ? '#E2C185' : c.value > 0 ? '#C4C9D6' : '#8E95A6'}
                    fontSize="9.5"
                    fontWeight={c.value > 0 && i === trendChart.peakIndex ? 700 : 400}
                  >
                    {c.label}
                  </text>
                ))}
              </svg>
            </button>
          </section>

          {/* 3. EDITING (Bottom Card) */}
          <section className="bestari-glass rounded-[20px] p-3.5 sm:px-6 sm:pt-[18px] sm:pb-5 flex-1 flex flex-col min-h-[124px] lg:min-h-[168px]">
            <div className="hidden sm:flex items-center justify-between">
              <h2 className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#B4BAC8]">Editing</h2>
              <button
                type="button"
                onClick={() => scrollToSection('editing-monitor')}
                aria-label="Lihat semua progres editing"
                className="w-8 h-8 rounded-[10px] bg-[#D9B878]/15 border border-[#D9B878]/32 flex items-center justify-center text-[#E2C185] cursor-pointer"
              >
                <PenLine className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 flex items-center gap-3.5 sm:gap-5 sm:-mt-1.5 sm:pb-2">
              <button
                type="button"
                data-no-scale
                onClick={() => scrollToSection('editing-monitor')}
                className="w-[82px] sm:w-[138px] shrink-0 flex flex-col items-center justify-center text-center cursor-pointer"
              >
                <span className="sm:hidden text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#B4BAC8]">Editing</span>
                <span className="font-figure-inter text-[44px] sm:text-[72px] xl:text-[84px] font-bold leading-[0.9] tracking-[-0.05em] text-[#F6F1E6] mt-1 sm:mt-0">
                  <CountUp value={activeEditing.length} />
                </span>
                <span className="mt-1.5 sm:mt-2.5 text-[10px] sm:text-[11.5px] text-[#B0B6C4] whitespace-nowrap">
                  <span className="hidden sm:inline">{editingDeadlinesNear.length} dekat SLA · </span>
                  <span className="text-[#E2C185] font-semibold">Max 10 hari</span>
                </span>
              </button>
              <div className="flex-1 min-w-0 self-stretch border-l border-white/[0.1] pl-3.5 sm:pl-5 flex flex-col justify-center gap-2 sm:gap-3">
                {editingPreview.length === 0 ? (
                  <span className="text-[12px] text-[#9DA3B3]">Tidak ada antrean editing.</span>
                ) : (
                  editingPreview.map((c, i) => (
                    <button
                      key={c.id}
                      type="button"
                      data-no-scale
                      onClick={() => onSelectClient(c)}
                      className={`w-full min-h-[36px] sm:min-h-[30px] flex items-center justify-between gap-2 text-left text-[12.5px] sm:text-[13.5px] text-[#ECE9E2] hover:text-white cursor-pointer group ${
                        i === 2 ? 'hidden sm:flex' : ''
                      }`}
                    >
                      <span className="flex items-baseline gap-1.5 min-w-0">
                        <span className="truncate">{c.client_name}</span>
                        <span className="text-[11px] text-[#A2A8B8] whitespace-nowrap shrink-0">· {formatDeadlineTag(c.editing_deadline)}</span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#D9B878] shrink-0 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                    </button>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>

        {/* MIDDLE PAIR: Dense Need Attention + Zoomed-Out Live Weather Map */}
        <div className="lg:col-span-8 lg:row-start-2 grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-[18px] min-w-0">
          <div className="order-1 md:order-2 flex">
            <div className="w-full flex flex-col [&>section]:flex-1">
              <LiveWeatherMapCard />
            </div>
          </div>

          <section className="order-2 md:order-1 bestari-attention-glass rounded-[20px] p-4 sm:px-[20px] sm:py-4.5 flex flex-col justify-start gap-2.5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                  <h2 className="text-[11.5px] sm:text-[12px] font-bold uppercase tracking-[0.08em]">
                    Need Attention ({attentionCounts.all})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => scrollToSection('need-attention-panel')}
                  className="text-[12px] font-medium text-rose-200 hover:text-white underline underline-offset-4 cursor-pointer min-h-[28px]"
                >
                  Lihat daftar
                </button>
              </div>

              {/* Compact Category Summary Chips (fills upper area cleanly without wasted space) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {attentionCounts.no_fg > 0 && (
                  <button
                    type="button"
                    data-no-scale
                    onClick={() => {
                      setAttentionFilter('no_fg');
                      scrollToSection('need-attention-panel');
                    }}
                    className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-rose-500/20 border border-rose-400/35 text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                  >
                    {attentionCounts.no_fg} FG Kosong
                  </button>
                )}
                {attentionCounts.selection_waiting > 0 && (
                  <button
                    type="button"
                    data-no-scale
                    onClick={() => {
                      setAttentionFilter('selection_waiting');
                      scrollToSection('need-attention-panel');
                    }}
                    className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-500/18 border border-amber-400/35 text-amber-200 hover:bg-amber-500/28 cursor-pointer"
                  >
                    {attentionCounts.selection_waiting} Seleksi Foto
                  </button>
                )}
                {attentionCounts.other > 0 && (
                  <button
                    type="button"
                    data-no-scale
                    onClick={() => {
                      setAttentionFilter('other');
                      scrollToSection('need-attention-panel');
                    }}
                    className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-white/[0.08] border border-white/[0.15] text-[#ECE9E2] hover:bg-white/[0.14] cursor-pointer"
                  >
                    {attentionCounts.other} Pelunasan DP
                  </button>
                )}
                {attentionCounts.editing_overdue + attentionCounts.editing_near > 0 && (
                  <button
                    type="button"
                    data-no-scale
                    onClick={() => {
                      setAttentionFilter(attentionCounts.editing_overdue > 0 ? 'editing_overdue' : 'editing_near');
                      scrollToSection('need-attention-panel');
                    }}
                    className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-rose-500/18 border border-rose-400/30 text-rose-200 hover:bg-rose-500/28 cursor-pointer"
                  >
                    {attentionCounts.editing_overdue + attentionCounts.editing_near} Deadline Editing
                  </button>
                )}
                {attentionCounts.all === 0 && (
                  <span className="text-[11.5px] text-emerald-300/90">
                    Semua operasional studio terpantau aman.
                  </span>
                )}
              </div>
            </div>

            {attentionItems.length === 0 ? (
              <div className="rounded-xl bg-black/25 border border-white/[0.09] px-3.5 py-3 flex items-center gap-2.5 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Semua jadwal, FG, dan deadline dalam kondisi aman.</span>
              </div>
            ) : (
              <div className="space-y-1.5 flex-1 flex flex-col justify-start">
                {attentionItems.slice(0, 4).map(item => (
                  <button
                    key={item.id}
                    type="button"
                    data-no-scale
                    onClick={() => onSelectClient(item.client)}
                    className="w-full text-left rounded-xl bg-black/30 hover:bg-black/45 border border-white/[0.09] px-3 py-2 flex items-start gap-2.5 transition-colors cursor-pointer"
                  >
                    <span
                      className={`mt-1.5 w-[7px] h-[7px] rounded-full shrink-0 ${
                        item.severity === 'critical'
                          ? 'bg-[#F43F5E]'
                          : item.severity === 'high'
                          ? 'bg-[#F59E0B]'
                          : 'bg-[#F4647B]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-semibold text-[#F6F1E6] truncate">{item.title}</div>
                      <div className="text-[10.5px] text-rose-200/80 truncate mt-0.5">
                        {item.badgeLabel} · {item.client.order_id}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* ROW 3: Reference Bottom Split (8 cols Aktivitas & Jadwal Hari Ini + 4 cols Portal Quick Access) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-stretch">
        {/* Left 8 Cols: Aktivitas Terbaru & Jadwal Hari Ini */}
        <div className="lg:col-span-8 cd-tray flex">
          <div className="cd-card w-full p-4 sm:p-6 flex flex-col justify-between gap-3.5 sm:gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock className="w-4 h-4 text-[#C5A572] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="text-[12px] sm:text-[13px] font-semibold uppercase tracking-[0.06em] text-[#F6F1E6]">
                    Aktivitas &amp; Jadwal Hari Ini
                  </h2>
                  <p className="text-xs text-[#9CA1AD] mt-0.5">
                    {sessionsToday.length} sesi foto hari ini dan log terbaru.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('audit-log-section')}
                className="text-xs font-medium text-[#D8B884] hover:underline cursor-pointer shrink-0"
              >
                Lihat Audit Log
              </button>
            </div>

            {compactFeedItems.length === 0 ? (
              <div className="py-5 text-center text-xs text-[#9CA1AD]">
                Belum ada sesi hari ini atau aktivitas terbaru yang tercatat.
              </div>
            ) : (
              <div className="space-y-2">
                {compactFeedItems.map(entry => (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 py-1.5 px-2 rounded-xl hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                          entry.kind === 'session' ? 'bg-[#C5A572]' : 'bg-white/30'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#F2F1ED] truncate">
                          {entry.title}
                        </div>
                        <p className="text-xs text-[#9CA1AD] truncate mt-0.5">{entry.meta}</p>
                      </div>
                    </div>
                    {entry.client && (
                      <button
                        type="button"
                        onClick={() => onSelectClient(entry.client!)}
                        className="shrink-0 text-xs font-medium text-[#D8B884] hover:underline cursor-pointer py-0.5"
                      >
                        Detail
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 4 Cols: Client & FG Portal Quick Access */}
        <div className="lg:col-span-4 cd-tray flex">
          <div className="cd-card w-full p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
            <div className="space-y-1.5">
              <h2 className="text-[12px] sm:text-[13px] font-semibold uppercase tracking-[0.06em] text-[#F6F1E6]">
                Client &amp; FG Portal Quick Access
              </h2>
              <p className="text-[12px] sm:text-[13px] text-[#9CA1AD] leading-relaxed">
                Buka portal wisudawan atau Portal Tim FG lapangan secara langsung.
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => (onOpenClientPortal ? onOpenClientPortal() : onNavigateTab('database'))}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[44px] px-3 sm:px-4 rounded-full text-xs font-semibold text-[#F6F1E6] bg-[#1C2230] hover:bg-[#252C3E] border border-white/[0.1] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#C5A572] shrink-0" aria-hidden="true" />
                <span>Portal Klien</span>
              </button>

              <button
                type="button"
                onClick={() => (onOpenFgPortal ? onOpenFgPortal() : onNavigateTab('schedule'))}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[44px] px-3 sm:px-4 rounded-full text-xs font-semibold text-[#F6F1E6] bg-[#1C2230] hover:bg-[#252C3E] border border-white/[0.1] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-[#C5A572] shrink-0" aria-hidden="true" />
                <span>Portal FG</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2B: FULL NEED ATTENTION PANEL (All Filters & Quick Actions Preserved) */}
      <section
        id="need-attention-panel"
        className="scroll-mt-28 cd-tray"
      >
        <div className="cd-card p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-amber-500/12 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display-figtree text-base font-semibold text-[#F6F1E6]">
                    Need Attention
                  </h2>
                  <span className="px-2.5 py-0.5 text-[11px] font-figure-inter font-semibold rounded-full bg-rose-950/70 text-rose-200 border border-rose-700/60">
                    {attentionCounts.all} Perlu Tindakan
                  </span>
                </div>
                <p className="text-xs text-[#9CA1AD] mt-0.5">
                  Daftar prioritas klien tanpa fotografer (FG), editing melewati/mendekati deadline, belum memilih foto edit, dan tindak lanjut penting lainnya.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('database')}
              className="text-xs font-semibold text-[#D8B884] hover:underline flex items-center gap-1 shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <span>Buka Main Database</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Category Filter Tabs (Swipeable on iPhone, Wrapped on sm+) */}
          <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-2 text-xs pb-0.5 sm:pb-0">
            {[
              { id: 'all' as AttentionCategory, label: `Semua (${attentionCounts.all})` },
              { id: 'no_fg' as AttentionCategory, label: `Belum Dapat FG (${attentionCounts.no_fg})` },
              {
                id: 'editing_overdue' as AttentionCategory,
                label: `Editing Overdue (${attentionCounts.editing_overdue})`
              },
              {
                id: 'editing_near' as AttentionCategory,
                label: `Dekat Deadline (${attentionCounts.editing_near})`
              },
              {
                id: 'selection_waiting' as AttentionCategory,
                label: `Belum Pilih Foto (${attentionCounts.selection_waiting})`
              },
              { id: 'other' as AttentionCategory, label: `Lainnya (${attentionCounts.other})` }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                data-no-scale
                onClick={() => setAttentionFilter(tab.id)}
                className={`shrink-0 min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors border cursor-pointer whitespace-nowrap ${
                  attentionFilter === tab.id
                    ? 'bg-[#C5A572] text-[#0B0C0F] border-[#C5A572] font-semibold'
                    : 'bg-[#10131C] text-[#9CA1AD] border-white/[0.08] hover:text-[#F2F1ED]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Alerts List */}
          {visibleAttentionItems.length === 0 ? (
            <div className="py-8 text-center bg-[#10131C] border border-white/[0.07] rounded-2xl space-y-1">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" aria-hidden="true" />
              <p className="text-xs font-semibold text-[#F2F1ED]">
                Tidak ada item Need Attention pada kategori ini!
              </p>
              <p className="text-[11px] text-[#9CA1AD]">
                Seluruh jadwal, FG, dan deadline berada dalam kondisi aman.
              </p>
            </div>
          ) : (
            <div className="max-h-[380px] overflow-y-auto space-y-2.5 pr-0.5">
              {visibleAttentionItems.map(item => {
                const sevStyles =
                  item.severity === 'critical'
                    ? 'border-l-rose-500 bg-rose-950/15'
                    : item.severity === 'high'
                    ? 'border-l-amber-400 bg-amber-950/15'
                    : 'border-l-sky-400 bg-[#191D29]';

                const badgeStyles =
                  item.severity === 'critical'
                    ? 'bg-rose-950/80 text-rose-200 border-rose-700/60'
                    : item.severity === 'high'
                    ? 'bg-amber-950/80 text-amber-200 border-amber-700/60'
                    : 'bg-sky-950/80 text-sky-200 border-sky-700/60';

                const IconComp =
                  item.category === 'no_fg'
                    ? UserX
                    : item.category === 'editing_overdue' || item.category === 'editing_near'
                    ? Clock
                    : item.category === 'selection_waiting'
                    ? ImageIcon
                    : AlertCircle;

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border border-white/[0.08] border-l-4 ${sevStyles} flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#C5A572]/40 transition-colors`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#10131C] border border-white/[0.08] text-[#C5A572] shrink-0 mt-0.5">
                        <IconComp className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${badgeStyles}`}
                          >
                            {item.badgeLabel}
                          </span>
                          <span className="text-xs font-semibold text-[#F2F1ED]">
                            {item.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9CA1AD] leading-relaxed">{item.description}</p>
                      </div>
                    </div>

                    <div
                      className={`shrink-0 gap-2 ${
                        item.waMessage
                          ? 'grid grid-cols-2 sm:flex sm:items-center w-full sm:w-auto'
                          : 'flex w-full sm:w-auto'
                      }`}
                    >
                      {item.waMessage && (
                        <a
                          href={buildWhatsAppLink(item.client.phone, item.waMessage)}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[44px] sm:min-h-0 px-3 py-1.5 text-xs sm:text-[11px] font-semibold text-emerald-300 bg-emerald-950/50 hover:bg-emerald-950 border border-emerald-800/60 rounded-full transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
                          <span>Kirim WA</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectClient(item.client)}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-1.5 text-xs sm:text-[11px] font-semibold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] rounded-full transition-colors cursor-pointer"
                      >
                        {item.category === 'no_fg' ? 'Isi Nama FG' : 'Buka Detail'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 2C: EDITING MONITOR */}
      <section id="editing-monitor" className="scroll-mt-28 cd-tray">
        <div className="cd-card p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.08]">
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#C5A572]" aria-hidden="true" />
              <h2 className="font-display-figtree text-base font-semibold text-[#F6F1E6]">
                Editing Monitor
              </h2>
            </div>
            <span className="text-xs font-figure-inter text-[#D8B884] font-semibold">
              {activeEditing.length} Antrean
            </span>
          </div>

          {activeEditing.length === 0 ? (
            <p className="text-xs text-[#9CA1AD] text-center py-6">
              Tidak ada antrean editing yang aktif saat ini.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {activeEditing.map(client => {
                const hasFg =
                  client.photographer?.trim() && client.photographer !== 'Belum Ditugaskan';
                const pickedCount = client.selected_photo_ids?.length || 0;
                return (
                  <div
                    key={client.id}
                    className="p-4 bg-[#191D29] border border-white/[0.08] rounded-2xl space-y-2.5 flex flex-col"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectClient(client)}
                          className="text-xs font-semibold text-[#F6F1E6] hover:text-[#D8B884] hover:underline text-left cursor-pointer"
                          title="Buka data klien"
                        >
                          {client.client_name}
                        </button>
                        <div className="text-[11px] text-[#9CA1AD] font-figure-inter">
                          {client.order_id} · {client.package_name} ({client.edit_quota} Foto)
                        </div>
                      </div>
                      <span className="shrink-0 px-2.5 py-0.5 text-[10px] font-figure-inter font-semibold bg-amber-950/80 text-amber-200 border border-amber-800/60 rounded-full">
                        Target: {formatDateIndo(client.editing_deadline)}
                      </span>
                    </div>

                    <div className="text-[11px] text-[#9CA1AD] space-y-0.5">
                      <div>Kampus: <span className="text-[#F2F1ED]">{client.campus || '-'}</span></div>
                      <div>
                        FG:{' '}
                        <span className={hasFg ? 'text-[#F2F1ED]' : 'text-amber-300'}>
                          {hasFg ? client.photographer : 'Belum Diisi'}
                        </span>
                      </div>
                      <div>
                        List edit:{' '}
                        <span className="text-[#F2F1ED]">
                          {pickedCount > 0 ? `${pickedCount} foto` : 'Belum ada'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectClient(client)}
                      className="text-xs sm:text-[11px] text-[#D8B884] font-semibold hover:underline self-start cursor-pointer py-0.5"
                    >
                      Lihat link Drive &amp; nomor foto &rarr;
                    </button>

                    {/* Single-Click "EDITING SELESAI & BUKA FINAL ACCESS" Button */}
                    <button
                      type="button"
                      onClick={() => onFinishEditingAndOpenFinalAccess(client.id)}
                      className="mt-auto w-full min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] rounded-full transition-colors cursor-pointer"
                      title="Satu tombol: mengubah status jadi Final Access, membuka folder Edited Files, menerbitkan invoice, dan masa akses 7 hari kalender"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>EDITING SELESAI &amp; BUKA FINAL ACCESS</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3: Two-Column Operational Command Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Left 8 Cols: Today's Tasks, Upcoming Sessions & DP Clients */}
        <div className="lg:col-span-8 space-y-4 sm:space-y-5">
          {/* Today's Tasks */}
          <div className="cd-tray">
            <div className="cd-card p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-white/[0.08]">
                <h2 className="font-display-figtree text-base font-semibold text-[#F6F1E6]">
                  Today&apos;s Tasks &amp; Operational Priorities
                </h2>
                <span className="text-xs font-figure-inter text-[#9CA1AD]">
                  Target Selesai Hari Ini
                </span>
              </div>

              <div className="space-y-2.5">
                {/* Task 1: Sesi foto hari ini */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-[#191D29] border border-white/[0.07] rounded-xl hover:border-[#C5A572]/35 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-sky-500/12 text-sky-300 rounded-lg shrink-0 mt-0.5">
                      <Camera className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-[#F2F1ED]">
                        Sesi Foto Wisuda Hari Ini ({sessionsToday.length} Booking)
                      </h3>
                      <p className="text-xs text-[#9CA1AD] mt-0.5 leading-relaxed">
                        {sessionsToday.length > 0
                          ? sessionsToday
                              .slice(0, 2)
                              .map(
                                s =>
                                  `${s.client_name} (${s.campus} · FG ${
                                    s.photographer?.trim() || 'Belum Diisi'
                                  }) ${s.session_time}`
                              )
                              .join('; ')
                          : 'Tidak ada sesi foto terjadwal hari ini.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (sessionsToday[0]) {
                        onSelectClient(sessionsToday[0]);
                      } else {
                        onNavigateTab('database');
                      }
                    }}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-[#D8B884] bg-[#C5A572]/10 sm:bg-transparent hover:bg-[#C5A572]/15 rounded-full transition-colors shrink-0 cursor-pointer text-center"
                  >
                    Buka Detail
                  </button>
                </div>

                {/* Task 2: Upload JPG Fotografer */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-[#191D29] border border-white/[0.07] rounded-xl hover:border-[#C5A572]/35 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-[#C5A572]/12 text-[#D8B884] rounded-lg shrink-0 mt-0.5">
                      <FolderOpen className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-[#F2F1ED]">
                        Pemeriksaan Folder JPG Drive Fotografer ({jpgUploadsPending.length} Antrean)
                      </h3>
                      <p className="text-xs text-[#9CA1AD] mt-0.5 leading-relaxed">
                        Periksa kelengkapan file RAW/JPG yang telah diunggah fotografer untuk sesi foto berjalan.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('database')}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-[#D6D8DF] bg-white/[0.05] sm:bg-transparent hover:text-[#F2F1ED] hover:bg-white/[0.08] rounded-full transition-colors shrink-0 cursor-pointer text-center"
                  >
                    Cek Drive
                  </button>
                </div>

                {/* Task 3: Klien belum seleksi foto */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-[#191D29] border border-white/[0.07] rounded-xl hover:border-amber-400/35 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-amber-500/12 text-amber-300 rounded-lg shrink-0 mt-0.5">
                      <Hourglass className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-[#F2F1ED]">
                        Reminder Seleksi Foto Klien ({selectionPending.length} Klien Menunggu)
                      </h3>
                      <p className="text-xs text-[#9CA1AD] mt-0.5 leading-relaxed">
                        {selectionPending.length > 0
                          ? `${selectionPending[0].client_name} (${selectionPending[0].campus}) dan ${Math.max(
                              0,
                              selectionPending.length - 1
                            )} klien lainnya belum mengirim list foto edit.`
                          : 'Seluruh klien galeri sudah mengirimkan list pilihan foto edit.'}
                      </p>
                    </div>
                  </div>
                  {selectionPending[0] ? (
                    <a
                      href={buildWhatsAppLink(
                        selectionPending[0].phone,
                        `Halo Kak ${selectionPending[0].client_name}, ini dari Bestari Graduation. Mengingatkan kembali bahwa galeri foto wisuda kakak di ${selectionPending[0].campus} sudah siap untuk dipilih di Client Portal ya kak. Terima kasih!`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full sm:w-auto min-h-[44px] sm:min-h-0 flex items-center justify-center px-3.5 py-2 sm:py-1.5 text-xs font-medium text-emerald-300 bg-emerald-950/40 sm:bg-transparent hover:bg-emerald-950/60 rounded-full transition-colors shrink-0"
                    >
                      Kirim WA
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('database')}
                      className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-[#D6D8DF] bg-white/[0.05] sm:bg-transparent hover:text-[#F2F1ED] hover:bg-white/[0.08] rounded-full transition-colors shrink-0 cursor-pointer text-center"
                    >
                      Lihat Data
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Sessions List */}
          <div id="upcoming-sessions" className="scroll-mt-28 cd-tray">
            <div className="cd-card p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-white/[0.08]">
                <h2 className="font-display-figtree text-sm sm:text-base font-semibold text-[#F6F1E6]">
                  Jadwal Sesi Foto Mendatang ({upcomingSessions.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('database')}
                  className="text-xs font-medium text-[#D8B884] hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <span>Lihat Semua</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {upcomingSessions.length === 0 ? (
                <p className="text-xs text-[#9CA1AD] text-center py-6">
                  Belum ada jadwal sesi foto mendatang untuk tahun {selectedYear}.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {upcomingSessions.map(c => {
                    const statusInfo = getStatusDetails(c.status);
                    return (
                      <button
                        type="button"
                        data-no-scale
                        key={c.id}
                        className="w-full text-left py-3 px-2 sm:px-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 hover:bg-white/[0.03] rounded-xl transition-colors cursor-pointer"
                        onClick={() => onSelectClient(c)}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-figure-inter font-semibold text-[#D8B884]">
                              {c.order_id}
                            </span>
                            <span className="text-xs font-semibold text-[#F2F1ED]">
                              {c.client_name}
                            </span>
                            <span className="text-[11px] text-[#9CA1AD]">·</span>
                            <span className="text-xs text-[#9CA1AD]">{c.campus}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9CA1AD]">
                            <span>Tgl: {formatDateIndo(c.photo_date)}</span>
                            <span>Jam: {c.session_time}</span>
                            <span
                              className={
                                c.photographer?.trim() && c.photographer !== 'Belum Ditugaskan'
                                  ? ''
                                  : 'text-amber-300 font-medium'
                              }
                            >
                              FG:{' '}
                              {c.photographer?.trim() && c.photographer !== 'Belum Ditugaskan'
                                ? c.photographer
                                : 'Belum Diisi'}
                            </span>
                            <span>Paket: {c.package_name}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-full border ${statusInfo.badgeBg} ${statusInfo.badgeText} ${statusInfo.badgeBorder}`}
                          >
                            {statusInfo.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Klien yang sudah bayar DP */}
          <div id="dp-clients" className="scroll-mt-28 cd-tray">
            <div className="cd-card p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-white/[0.08]">
                <h2 className="font-display-figtree text-sm sm:text-base font-semibold text-[#F6F1E6]">
                  Klien Sudah Bayar DP ({pendingPaymentsClients.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('finance')}
                  className="text-xs font-medium text-[#D8B884] hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <span>Buka Finance</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {pendingPaymentsClients.length === 0 ? (
                <p className="text-xs text-[#9CA1AD] text-center py-6">
                  Belum ada klien dengan status DP.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {pendingPaymentsClients.map(c => (
                    <button
                      type="button"
                      data-no-scale
                      key={c.id}
                      onClick={() => onSelectClient(c)}
                      className="w-full text-left py-3 px-2 sm:px-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/[0.03] rounded-xl transition-colors cursor-pointer"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-figure-inter font-semibold text-[#D8B884]">{c.order_id}</span>
                          <span className="text-xs font-semibold text-[#F2F1ED]">{c.client_name}</span>
                          <span className="text-[11px] text-[#9CA1AD]">·</span>
                          <span className="text-xs text-[#9CA1AD]">{c.campus}</span>
                        </div>
                        <div className="text-xs text-[#9CA1AD]">
                          Tgl foto: {formatDateIndo(c.photo_date)} · Paket: {c.package_name}
                        </div>
                      </div>
                      <span className="self-start sm:self-auto shrink-0 px-2.5 py-1 text-[11px] font-medium rounded-full border bg-amber-950/60 text-amber-200 border-amber-800/60">
                        DP · menunggu pelunasan
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 4 Cols: Smart Reminders & Recent State Transitions */}
        <div className="lg:col-span-4 space-y-5">
          {/* Smart Reminders Feed */}
          <div className="cd-tray">
            <div className="cd-card p-4 sm:p-6">
              <div className="flex items-center gap-2 mb-4 pb-3 border-b border-white/[0.08]">
                <AlertCircle className="w-4 h-4 text-[#C5A572]" aria-hidden="true" />
                <h2 className="font-display-figtree text-sm sm:text-base font-semibold text-[#F6F1E6]">
                  Smart Reminders
                </h2>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3.5 bg-[#191D29] border border-white/[0.07] rounded-xl space-y-1">
                  <span className="font-semibold text-[#F2F1ED] block">DP Masuk Belum Dikonfirmasi</span>
                  <p className="text-[#9CA1AD] leading-snug">
                    Ada {requests.length} calon wisudawan di antrean Booking Requests menunggu verifikasi.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('requests')}
                    className="text-[11px] text-[#D8B884] font-semibold hover:underline inline-block mt-1 cursor-pointer"
                  >
                    Buka Antrean &rarr;
                  </button>
                </div>

                <div className="p-3.5 bg-[#191D29] border border-white/[0.07] rounded-xl space-y-1">
                  <span className="font-semibold text-[#F2F1ED] block">
                    Final Access Aktif ({finalAccessClients.length})
                  </span>
                  {finalAccessClients.length > 0 ? (
                    <p className="text-[#9CA1AD] leading-snug">
                      {finalAccessClients[0].client_name} ({finalAccessClients[0].order_id})
                      {finalAccessClients[0].final_access_expires_at
                        ? ` memiliki akses unduh hingga ${formatDateIndo(finalAccessClients[0].final_access_expires_at)}.`
                        : ' sedang dalam tahap Final Delivery.'}
                    </p>
                  ) : (
                    <p className="text-[#9CA1AD] leading-snug">
                      Belum ada klien yang sedang aktif di tahap Final Access saat ini.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Recent State Transitions */}
          <div className="cd-tray">
            <div className="cd-card p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-3 pb-3 border-b border-white/[0.08]">
                <h2 className="font-display-figtree text-sm sm:text-base font-semibold text-[#F6F1E6]">
                  Recent State Transitions
                </h2>
                <a
                  href="#audit-log-section"
                  className="text-[11px] font-semibold text-[#D8B884] hover:underline shrink-0"
                >
                  Lihat Semua &darr;
                </a>
              </div>
              {logs.length === 0 ? (
                <p className="text-xs text-[#9CA1AD] py-4 text-center">
                  Belum ada log transisi status.
                </p>
              ) : (
                <div className="space-y-3">
                  {logs.slice(0, 4).map(log => (
                    <div
                      key={log.id}
                      className="text-xs space-y-1 pb-2.5 border-b border-white/[0.06] last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2 text-[#9CA1AD]">
                        <span className="font-figure-inter text-[10px] px-2 py-0.5 rounded-full bg-[#10131C] border border-white/[0.08] text-[#D8B884]">
                          {log.admin_user_id || 'ADM-001'}
                        </span>
                        <span className="text-[10px] font-figure-inter">{log.timestamp}</span>
                      </div>
                      <div className="font-semibold text-[#F2F1ED] text-[11px]">
                        {log.order_id ? `${log.order_id} · ${log.client_name}` : log.action}
                      </div>
                      <p className="text-[#9CA1AD] text-[11px] leading-relaxed">{log.details}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4. DETAILED AUDIT LOG & PROJECT PROGRESSION SYSTEM */}
      <section
        id="audit-log-section"
        className="scroll-mt-28 cd-tray"
      >
        <div className="cd-card overflow-hidden">
          {/* Audit Log Header */}
          <div className="p-4 sm:p-5 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#191D29] border border-[#C5A572]/30 flex items-center justify-center text-[#C5A572] shrink-0">
                <History className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display-figtree text-sm sm:text-base font-semibold text-[#F6F1E6]">
                    Detailed Audit Log &amp; Project Progression
                  </h2>
                  <span className="px-2 py-0.5 text-[10px] font-figure-inter font-semibold bg-[#C5A572]/15 text-[#D8C49D] border border-[#C5A572]/30 rounded-full">
                    {stateTransitionCount} Transisi · {logs.length} Log
                  </span>
                </div>
                <p className="text-xs text-[#9CA1AD] mt-0.5">
                  Rekam jejak otomatis setiap perpindahan tahap proyek, timestamp presisi, dan penanggung jawab.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportAuditCsv}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-[#F2F1ED] bg-[#1C2230] hover:bg-[#252C3E] border border-white/[0.1] rounded-full transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#C5A572]" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Audit Log Filters */}
          <div className="p-3.5 sm:p-4 bg-[#10131C]/80 border-b border-white/[0.08] space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
              {/* Search Box */}
              <div className="relative md:col-span-5">
                <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#9CA1AD] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Cari catatan audit"
                  value={auditSearch}
                  onChange={e => setAuditSearch(e.target.value)}
                  placeholder="Cari Order ID, Klien, Admin ID..."
                  className="w-full min-h-[44px] sm:min-h-0 pl-9 pr-3 py-2 bg-[#141822] border border-white/[0.1] rounded-xl text-base sm:text-xs text-[#F2F1ED] placeholder-[#8E95A7] focus:outline-none focus:border-[#C5A572]"
                />
              </div>

              {/* Client Progression Filter */}
              <div className="md:col-span-4">
                <select
                  aria-label="Filter proyek klien"
                  value={auditClientFilter}
                  onChange={e => setAuditClientFilter(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 bg-[#141822] border border-white/[0.1] rounded-xl text-base sm:text-xs text-[#F2F1ED] focus:outline-none focus:border-[#C5A572] cursor-pointer"
                >
                  <option value="all">Semua Proyek Klien</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.order_id}>
                      {c.order_id} · {c.client_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Admin Operator Filter */}
              <div className="md:col-span-3">
                <select
                  aria-label="Filter operator admin"
                  value={auditAdminFilter}
                  onChange={e => setAuditAdminFilter(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 bg-[#141822] border border-white/[0.1] rounded-xl text-base sm:text-xs text-[#F2F1ED] focus:outline-none focus:border-[#C5A572] font-figure-inter cursor-pointer"
                >
                  <option value="all">Semua Admin / Actor ID</option>
                  {uniqueAdminIds.map(id => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Event Category Tabs (Swipeable on iPhone) */}
            <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-2 text-xs pb-0.5 sm:pb-0">
              <span className="shrink-0 text-[11px] text-[#9CA1AD] font-semibold flex items-center gap-1 mr-1">
                <Filter className="w-3 h-3" aria-hidden="true" />
                <span>Kategori:</span>
              </span>
              {[
                { id: 'all', label: `Semua (${logs.length})` },
                { id: 'state_transition', label: `Transisi (${stateTransitionCount})` },
                { id: 'payment', label: 'Pembayaran' },
                { id: 'data_update', label: 'Edit Data' },
                { id: 'portal_action', label: 'Portal Klien' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  data-no-scale
                  onClick={() => setAuditTypeFilter(tab.id)}
                  className={`shrink-0 min-h-[44px] sm:min-h-[36px] px-3.5 sm:px-3 py-1.5 sm:py-1 rounded-full text-xs sm:text-[11px] font-semibold transition-colors border cursor-pointer whitespace-nowrap ${
                    auditTypeFilter === tab.id
                      ? 'bg-[#C5A572] text-[#0B0C0F] border-[#C5A572]'
                      : 'bg-[#141822] text-[#9CA1AD] border-white/[0.08] hover:text-[#F2F1ED]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Audit Log Card List (iPhone 14 Pro friendly, zero sideways table scroll) */}
          <div className="md:hidden divide-y divide-white/[0.07]">
            {visibleAuditLogs.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-[#9CA1AD]">
                Belum ada catatan audit yang cocok dengan filter saat ini.
              </div>
            ) : (
              visibleAuditLogs.map(log => {
                const matchedClient = clients.find(
                  c => c.id === log.client_id || c.order_id === log.order_id
                );
                const isTransition = Boolean(log.from_status && log.to_status);

                return (
                  <div key={log.id} className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#10131C] border border-[#C5A572]/30 font-figure-inter text-[10px] font-semibold text-[#D8B884]">
                        <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                        <span>{log.admin_user_id || 'ADM-001'}</span>
                      </span>
                      <span className="font-figure-inter text-[11px] text-[#9CA1AD]">
                        {log.timestamp}
                      </span>
                    </div>

                    {log.order_id ? (
                      <button
                        type="button"
                        onClick={() => matchedClient && onSelectClient(matchedClient)}
                        disabled={!matchedClient}
                        className={`text-left block ${matchedClient ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <span className="font-figure-inter font-semibold text-[#D8B884]">
                          {log.order_id}
                        </span>
                        <span className="text-[#9CA1AD]"> · </span>
                        <span className="font-semibold text-[#F2F1ED]">{log.client_name || '-'}</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#9CA1AD] block">Sistem Global · {log.actor}</span>
                    )}

                    <div>
                      {isTransition ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full bg-[#10131C] border border-white/[0.08] text-[11px] text-[#9CA1AD] font-medium">
                            {getAuditStatusLabel(log.from_status)}
                          </span>
                          <ArrowRight className="w-3 h-3 text-[#C5A572] shrink-0" aria-hidden="true" />
                          <span className="px-2 py-0.5 rounded-full bg-emerald-950/50 border border-emerald-700/50 text-[11px] text-emerald-300 font-semibold">
                            {getAuditStatusLabel(log.to_status)}
                          </span>
                        </div>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-[#10131C] border border-white/[0.08] text-[11px] text-[#9CA1AD] font-medium">
                          {log.action}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#E8E6E0] leading-relaxed">{log.details}</p>

                    {log.changed_fields && log.changed_fields.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {log.changed_fields.map(f => (
                          <span
                            key={f}
                            className="px-1.5 py-0.5 text-[10px] font-figure-inter bg-[#10131C] border border-white/[0.08] text-[#9CA1AD] rounded"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Audit Log Table (md+) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#10131C] border-b border-white/[0.08] text-[#9CA1AD] font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4 font-figure-inter">Timestamp</th>
                  <th className="py-3 px-4">Admin User ID</th>
                  <th className="py-3 px-4">Proyek / Klien</th>
                  <th className="py-3 px-4">Transisi Tahap (Progression)</th>
                  <th className="py-3 px-4">Detail Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {visibleAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#9CA1AD]">
                      Belum ada catatan audit yang cocok dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  visibleAuditLogs.map(log => {
                    const matchedClient = clients.find(
                      c => c.id === log.client_id || c.order_id === log.order_id
                    );
                    const isTransition = Boolean(log.from_status && log.to_status);

                    return (
                      <tr
                        key={log.id}
                        className="hover:bg-white/[0.03] transition-colors align-top"
                      >
                        {/* Timestamp */}
                        <td className="py-3.5 px-4 font-figure-inter text-[11px] text-[#9CA1AD] whitespace-nowrap">
                          {log.timestamp}
                        </td>

                        {/* Admin User ID & Actor */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-full bg-[#10131C] border border-[#C5A572]/30 font-figure-inter text-[11px] font-semibold text-[#D8B884]">
                              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                              <span>{log.admin_user_id || 'ADM-001'}</span>
                            </span>
                            <span className="text-[11px] text-[#9CA1AD]">{log.actor}</span>
                          </div>
                        </td>

                        {/* Project / Client */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {log.order_id ? (
                            <button
                              type="button"
                              onClick={() => matchedClient && onSelectClient(matchedClient)}
                              disabled={!matchedClient}
                              className={`text-left group ${
                                matchedClient ? 'cursor-pointer' : 'cursor-default'
                              }`}
                            >
                              <span className="font-figure-inter font-semibold text-[#D8B884] group-hover:underline block">
                                {log.order_id}
                              </span>
                              <span className="text-[11px] text-[#F2F1ED] block">
                                {log.client_name || '-'}
                              </span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#9CA1AD]">Sistem Global</span>
                          )}
                        </td>

                        {/* Progression Badges */}
                        <td className="py-3.5 px-4">
                          {isTransition ? (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 rounded-full bg-[#10131C] border border-white/[0.08] text-[11px] text-[#9CA1AD] font-medium">
                                {getAuditStatusLabel(log.from_status)}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-[#C5A572] shrink-0" aria-hidden="true" />
                              <span className="px-2 py-0.5 rounded-full bg-emerald-950/50 border border-emerald-700/50 text-[11px] text-emerald-300 font-semibold">
                                {getAuditStatusLabel(log.to_status)}
                              </span>
                            </div>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-[#10131C] border border-white/[0.08] text-[11px] text-[#9CA1AD] font-medium">
                              {log.action}
                            </span>
                          )}
                        </td>

                        {/* Details */}
                        <td className="py-3.5 px-4 max-w-md">
                          <p className="text-xs text-[#F2F1ED] leading-relaxed">{log.details}</p>
                          {log.changed_fields && log.changed_fields.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {log.changed_fields.map(f => (
                                <span
                                  key={f}
                                  className="px-1.5 py-0.5 text-[10px] font-figure-inter bg-[#10131C] border border-white/[0.08] text-[#9CA1AD] rounded"
                                >
                                  {f}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="p-3.5 bg-[#10131C] border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#9CA1AD]">
            <span>
              Menampilkan {visibleAuditLogs.length} dari {filteredAuditLogs.length} catatan audit
            </span>
            {filteredAuditLogs.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllAuditLogs(!showAllAuditLogs)}
                className="text-[#D8B884] hover:underline font-semibold cursor-pointer self-start sm:self-auto"
              >
                {showAllAuditLogs
                  ? 'Tampilkan Lebih Sedikit (10 Terbaru)'
                  : `Tampilkan Semua (${filteredAuditLogs.length} Log)`}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
